use std::path::Path;

use chrono::Utc;
use image::RgbaImage;
use uuid::Uuid;

use crate::error::AppError;
use crate::file_manager::{append_history_entry, write_bytes_safely};
use crate::ico_generator::{generate_ico_bytes, validate_ico_bytes};
use crate::image_processor::{encode_rgba_to_png_bytes, has_transparent_pixels};
use crate::models::{
    BackgroundMode, ExportFormat, ExportOptions, ExportResult, HistoryEntry,
};
use crate::resize_engine::{render_all_resolutions, render_single_size};

/// Exports a single icon source as multi-resolution ICO, PNG, or transparent PNG,
/// validates ICO containers strictly before returning, and records history.
pub fn export_single(
    source: &RgbaImage,
    source_path: Option<&str>,
    source_name: &str,
    options: &ExportOptions,
    encode_all_as_png: bool,
    record_history: bool,
) -> Result<ExportResult, AppError> {
    let output_path = Path::new(&options.output_path);
    if options.output_path.trim().is_empty() {
        return Err(AppError::Validation(
            "Debes especificar una ruta de salida válida.".to_string(),
        ));
    }

    let result = match options.format {
        ExportFormat::Ico => {
            if options.resolutions.is_empty() {
                return Err(AppError::Validation(
                    "Selecciona al menos una resolución para exportar el archivo ICO.".to_string(),
                ));
            }
            let frames =
                render_all_resolutions(source, &options.resolutions, &options.transform)?;
            let ico_bytes = generate_ico_bytes(&frames, encode_all_as_png)?;
            let expected_sizes: Vec<u32> = frames.iter().map(|(s, _)| *s).collect();
            let validation = validate_ico_bytes(&ico_bytes, Some(&expected_sizes))?;
            if !validation.is_valid {
                return Err(AppError::Ico(format!(
                    "El archivo ICO generado no superó la validación: {}",
                    validation.warnings.join("; ")
                )));
            }

            let file_size_bytes = write_bytes_safely(output_path, &ico_bytes)?;
            let max_size = *expected_sizes.iter().max().unwrap_or(&256);

            ExportResult {
                output_path: output_path.to_string_lossy().to_string(),
                format: ExportFormat::Ico,
                file_size_bytes,
                resolution_count: validation.entry_count,
                width: max_size,
                height: max_size,
                has_transparency: validation.has_transparency,
                validation: Some(validation),
            }
        }
        ExportFormat::Png => {
            let size = options.png_size.unwrap_or(256).clamp(16, 1024);
            let img = render_single_size(source, size, &options.transform)?;
            let has_alpha = has_transparent_pixels(&img);
            let png_bytes = encode_rgba_to_png_bytes(&img)?;
            let file_size_bytes = write_bytes_safely(output_path, &png_bytes)?;

            ExportResult {
                output_path: output_path.to_string_lossy().to_string(),
                format: ExportFormat::Png,
                file_size_bytes,
                resolution_count: 1,
                width: size,
                height: size,
                has_transparency: has_alpha,
                validation: None,
            }
        }
        ExportFormat::PngTransparent => {
            let size = options.png_size.unwrap_or(256).clamp(16, 1024);
            let mut tx = options.transform.clone();
            tx.background_mode = BackgroundMode::Transparent;
            let img = render_single_size(source, size, &tx)?;
            let has_alpha = has_transparent_pixels(&img);
            let png_bytes = encode_rgba_to_png_bytes(&img)?;
            let file_size_bytes = write_bytes_safely(output_path, &png_bytes)?;

            ExportResult {
                output_path: output_path.to_string_lossy().to_string(),
                format: ExportFormat::PngTransparent,
                file_size_bytes,
                resolution_count: 1,
                width: size,
                height: size,
                has_transparency: has_alpha,
                validation: None,
            }
        }
    };

    if record_history {
        let recorded_resolutions = match options.format {
            ExportFormat::Ico => {
                let mut res = options.resolutions.clone();
                res.sort_unstable();
                res.dedup();
                res
            }
            ExportFormat::Png | ExportFormat::PngTransparent => {
                vec![result.width]
            }
        };
        let entry = HistoryEntry {
            id: Uuid::new_v4().to_string(),
            timestamp: Utc::now().to_rfc3339(),
            source_name: source_name.to_string(),
            source_path: source_path.map(|s| s.to_string()),
            output_path: result.output_path.clone(),
            format: result.format,
            resolutions: recorded_resolutions,
            file_size_bytes: result.file_size_bytes,
            has_transparency: result.has_transparency,
            algorithm: options.transform.algorithm,
        };
        let _ = append_history_entry(entry);
    }

    Ok(result)
}
