use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;

use rayon::prelude::*;
use uuid::Uuid;

use crate::error::AppError;
use crate::export_manager::export_single;
use crate::file_manager::resolve_output_path;
use crate::image_processor::load_from_path;
use crate::models::{
    BatchItemResult, BatchItemStatus, BatchJobConfig, BatchProgressEvent, BatchSummary,
    ExportOptions,
};
use crate::resize_engine::auto_calibrate;

/// Executes a parallel batch conversion using Rayon while emitting live
/// per-file progress events and respecting cancellation without blocking the UI.
pub fn run_batch_job<F>(
    config: BatchJobConfig,
    encode_all_as_png: bool,
    cancel_flag: Arc<AtomicBool>,
    record_history: bool,
    on_progress: F,
) -> Result<BatchSummary, AppError>
where
    F: Fn(BatchProgressEvent) + Send + Sync,
{
    if config.input_paths.is_empty() {
        return Err(AppError::Batch(
            "No se seleccionaron archivos para convertir.".to_string(),
        ));
    }
    if config.output_dir.trim().is_empty() {
        return Err(AppError::Batch(
            "Debes elegir una carpeta de destino.".to_string(),
        ));
    }

    let output_dir = Path::new(&config.output_dir);
    if !output_dir.exists() {
        fs::create_dir_all(output_dir).map_err(|err| {
            AppError::Batch(format!(
                "No se pudo crear la carpeta de destino '{}': {err}",
                output_dir.display()
            ))
        })?;
    }

    cancel_flag.store(false, Ordering::SeqCst);
    let job_id = Uuid::new_v4().to_string();
    let total = config.input_paths.len();
    let completed = AtomicUsize::new(0);
    let succeeded = AtomicUsize::new(0);
    let failed = AtomicUsize::new(0);
    let start = Instant::now();

    // Assigned before going parallel so two inputs with the same stem never share an output.
    let mut reserved = HashSet::new();
    let target_paths: Vec<_> = config
        .input_paths
        .iter()
        .map(|input| {
            resolve_output_path(
                output_dir,
                Path::new(input),
                config.export_format,
                config.overwrite,
                &mut reserved,
            )
        })
        .collect();

    let items: Vec<BatchItemResult> = config
        .input_paths
        .par_iter()
        .zip(&target_paths)
        .map(|(input_str, target_path)| {
            let input_path = Path::new(input_str);
            let file_name = input_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| input_str.clone());

            if cancel_flag.load(Ordering::SeqCst) {
                let item = BatchItemResult {
                    input_path: input_str.clone(),
                    file_name,
                    output_path: None,
                    status: BatchItemStatus::Cancelled,
                    source_dimensions: None,
                    resolution_count: 0,
                    file_size_bytes: None,
                    error_message: Some("Cancelado por el usuario.".to_string()),
                };
                let c = completed.fetch_add(1, Ordering::SeqCst) + 1;
                on_progress(BatchProgressEvent {
                    job_id: job_id.clone(),
                    completed: c,
                    total,
                    succeeded: succeeded.load(Ordering::SeqCst),
                    failed: failed.load(Ordering::SeqCst),
                    item: item.clone(),
                });
                return item;
            }

            let result: Result<BatchItemResult, AppError> = (|| {
                let (session, _) = load_from_path(input_path)?;
                let effective_transform = if config.auto_calibrate {
                    auto_calibrate(
                        &session.active_image,
                        session.source_info.is_vector,
                        session.source_info.is_icns,
                        &config.transform,
                    )
                    .recommended_options
                } else {
                    config.transform.clone()
                };
                let export_opts = ExportOptions {
                    format: config.export_format,
                    output_path: target_path.to_string_lossy().to_string(),
                    resolutions: config.resolutions.clone(),
                    transform: effective_transform,
                    png_size: config.png_size,
                };
                let exported = export_single(
                    &session.active_image,
                    Some(input_str),
                    &session.source_info.file_name,
                    &export_opts,
                    encode_all_as_png,
                    record_history,
                )?;
                Ok(BatchItemResult {
                    input_path: input_str.clone(),
                    file_name: file_name.clone(),
                    output_path: Some(exported.output_path),
                    status: BatchItemStatus::Completed,
                    source_dimensions: Some((session.source_info.width, session.source_info.height)),
                    resolution_count: exported.resolution_count,
                    file_size_bytes: Some(exported.file_size_bytes),
                    error_message: None,
                })
            })();

            let item = match result {
                Ok(ok_item) => {
                    succeeded.fetch_add(1, Ordering::SeqCst);
                    ok_item
                }
                Err(err) => {
                    failed.fetch_add(1, Ordering::SeqCst);
                    BatchItemResult {
                        input_path: input_str.clone(),
                        file_name,
                        output_path: None,
                        status: BatchItemStatus::Failed,
                        source_dimensions: None,
                        resolution_count: 0,
                        file_size_bytes: None,
                        error_message: Some(err.to_string()),
                    }
                }
            };

            let c = completed.fetch_add(1, Ordering::SeqCst) + 1;
            on_progress(BatchProgressEvent {
                job_id: job_id.clone(),
                completed: c,
                total,
                succeeded: succeeded.load(Ordering::SeqCst),
                failed: failed.load(Ordering::SeqCst),
                item: item.clone(),
            });

            item
        })
        .collect();

    Ok(BatchSummary {
        job_id,
        output_dir: config.output_dir,
        total,
        succeeded: succeeded.load(Ordering::SeqCst),
        failed: failed.load(Ordering::SeqCst),
        cancelled: cancel_flag.load(Ordering::SeqCst),
        elapsed_ms: start.elapsed().as_millis() as u64,
        items,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ExportFormat, TransformOptions, STANDARD_RESOLUTIONS};
    use image::{Rgba, RgbaImage};
    use std::sync::Mutex;

    #[test]
    fn same_stem_inputs_get_distinct_outputs_even_when_overwriting() {
        let in_dir = tempfile::tempdir().unwrap();
        let out_dir = tempfile::tempdir().unwrap();
        let img = RgbaImage::from_pixel(64, 64, Rgba([1, 2, 3, 255]));
        let inputs: Vec<String> = ["logo.png", "Logo.bmp"]
            .iter()
            .map(|name| {
                let path = in_dir.path().join(name);
                img.save(&path).unwrap();
                path.to_string_lossy().to_string()
            })
            .collect();

        let summary = run_batch_job(
            BatchJobConfig {
                input_paths: inputs,
                output_dir: out_dir.path().to_string_lossy().to_string(),
                export_format: ExportFormat::Ico,
                resolutions: vec![16, 32],
                transform: TransformOptions::default(),
                png_size: None,
                overwrite: true,
                auto_calibrate: false,
            },
            false,
            Arc::new(AtomicBool::new(false)),
            false,
            |_| {},
        )
        .unwrap();

        assert_eq!(summary.succeeded, 2);
        assert_eq!(fs::read_dir(out_dir.path()).unwrap().count(), 2);
    }

    #[test]
    fn processes_valid_and_corrupt_files_in_parallel_preserving_names() {
        let in_dir = tempfile::tempdir().unwrap();
        let out_dir = tempfile::tempdir().unwrap();

        let good_a = in_dir.path().join("AlphaApp.png");
        let good_b = in_dir.path().join("BetaTool.svg");
        let bad_c = in_dir.path().join("Corrupt.png");

        let img = RgbaImage::from_pixel(128, 128, Rgba([59, 130, 246, 255]));
        img.save(&good_a).unwrap();
        fs::write(
            &good_b,
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#3B82F6"/></svg>"##,
        )
        .unwrap();
        fs::write(&bad_c, b"not a real png").unwrap();

        let events = Arc::new(Mutex::new(Vec::new()));
        let events_cb = events.clone();

        let summary = run_batch_job(
            BatchJobConfig {
                input_paths: vec![
                    good_a.to_string_lossy().to_string(),
                    good_b.to_string_lossy().to_string(),
                    bad_c.to_string_lossy().to_string(),
                ],
                output_dir: out_dir.path().to_string_lossy().to_string(),
                export_format: ExportFormat::Ico,
                resolutions: STANDARD_RESOLUTIONS.to_vec(),
                transform: TransformOptions::default(),
                png_size: None,
                overwrite: true,
                auto_calibrate: true,
            },
            true,
            Arc::new(AtomicBool::new(false)),
            false,
            move |ev| events_cb.lock().unwrap().push(ev),
        )
        .unwrap();

        assert_eq!(summary.total, 3);
        assert_eq!(summary.succeeded, 2);
        assert_eq!(summary.failed, 1);
        assert!(!summary.cancelled);
        assert!(out_dir.path().join("AlphaApp.ico").exists());
        assert!(out_dir.path().join("BetaTool.ico").exists());
        assert!(!out_dir.path().join("Corrupt.ico").exists());
        assert_eq!(events.lock().unwrap().len(), 3);
    }
}
