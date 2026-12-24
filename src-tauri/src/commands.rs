use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Emitter, State};

use crate::batch_processor::run_batch_job;
use crate::error::AppError;
use crate::export_manager::export_single;
use crate::file_manager::{
    clear_history, delete_history_entry, load_history, scan_supported_images,
};
use crate::ico_generator::validate_ico_bytes;
use crate::image_processor::{
    build_preview_bundle, build_source_preview, calibrate_session, load_from_bytes, load_from_path,
    select_icns_entry, ActiveSession,
};
use crate::macosicons_integration::{
    download_icon_to_cache, get_capability_status, search_icons,
};
use crate::models::{
    AppSettings, BatchJobConfig, BatchSummary, CalibrationReport, ExportOptions, ExportResult,
    HistoryEntry, IcoValidationReport, LoadImageResponse, MacOsIconsCapabilityStatus,
    MacOsIconsSearchResult, RenderPreviewResult, SourceImageInfo, TransformOptions,
};
use crate::settings_manager::save_settings;

/// Managed Tauri application state shared safely across commands.
pub struct AppState {
    pub session: Arc<Mutex<Option<ActiveSession>>>,
    pub settings: Arc<Mutex<AppSettings>>,
    pub batch_cancel_flag: Arc<AtomicBool>,
}

impl AppState {
    pub fn new(initial_settings: AppSettings) -> Self {
        Self {
            session: Arc::new(Mutex::new(None)),
            settings: Arc::new(Mutex::new(initial_settings)),
            batch_cancel_flag: Arc::new(AtomicBool::new(false)),
        }
    }
}

#[tauri::command]
pub async fn load_image_from_path(
    path: String,
    state: State<'_, AppState>,
) -> Result<LoadImageResponse, AppError> {
    let session_arc = state.session.clone();
    tokio::task::spawn_blocking(move || {
        let (session, icns_inspection) = load_from_path(Path::new(&path))?;
        let source_info = session.source_info.clone();
        let source_preview_data_url = build_source_preview(&session.active_image)?;
        *session_arc.lock().map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))? =
            Some(session);
        Ok(LoadImageResponse {
            source_info,
            icns_inspection,
            source_preview_data_url,
        })
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn load_image_from_bytes(
    file_name: String,
    bytes: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<LoadImageResponse, AppError> {
    let session_arc = state.session.clone();
    tokio::task::spawn_blocking(move || {
        let (session, icns_inspection) = load_from_bytes(&file_name, &bytes, None)?;
        let source_info = session.source_info.clone();
        let source_preview_data_url = build_source_preview(&session.active_image)?;
        *session_arc.lock().map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))? =
            Some(session);
        Ok(LoadImageResponse {
            source_info,
            icns_inspection,
            source_preview_data_url,
        })
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn select_icns_source(
    index: usize,
    state: State<'_, AppState>,
) -> Result<(SourceImageInfo, String), AppError> {
    let session_arc = state.session.clone();
    tokio::task::spawn_blocking(move || {
        let mut guard = session_arc
            .lock()
            .map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))?;
        let session = guard.as_mut().ok_or(AppError::NoActiveSession)?;
        let info = select_icns_entry(session, index)?;
        let preview = build_source_preview(&session.active_image)?;
        Ok((info, preview))
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn clear_active_image(state: State<'_, AppState>) -> Result<(), AppError> {
    let mut guard = state
        .session
        .lock()
        .map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))?;
    *guard = None;
    Ok(())
}

#[tauri::command]
pub async fn render_preview(
    options: TransformOptions,
    resolutions: Vec<u32>,
    state: State<'_, AppState>,
) -> Result<RenderPreviewResult, AppError> {
    let session_arc = state.session.clone();
    let encode_all_as_png = state
        .settings
        .lock()
        .map(|s| s.encode_all_as_png)
        .unwrap_or(false);

    tokio::task::spawn_blocking(move || {
        let guard = session_arc
            .lock()
            .map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))?;
        let session = guard.as_ref().ok_or(AppError::NoActiveSession)?;
        build_preview_bundle(session, &options, &resolutions, encode_all_as_png)
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn auto_calibrate_icon(
    current: TransformOptions,
    state: State<'_, AppState>,
) -> Result<CalibrationReport, AppError> {
    let session_arc = state.session.clone();
    tokio::task::spawn_blocking(move || {
        let guard = session_arc
            .lock()
            .map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))?;
        let session = guard.as_ref().ok_or(AppError::NoActiveSession)?;
        Ok(calibrate_session(session, &current))
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn export_icon(
    options: ExportOptions,
    state: State<'_, AppState>,
) -> Result<ExportResult, AppError> {
    let session_arc = state.session.clone();
    let encode_all_as_png = state
        .settings
        .lock()
        .map(|s| s.encode_all_as_png)
        .unwrap_or(false);

    tokio::task::spawn_blocking(move || {
        let (image_clone, source_path, source_name) = {
            let guard = session_arc
                .lock()
                .map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))?;
            let session = guard.as_ref().ok_or(AppError::NoActiveSession)?;
            (
                session.active_image.clone(),
                session.source_info.file_path.clone(),
                session.source_info.file_name.clone(),
            )
        };
        export_single(
            &image_clone,
            source_path.as_deref(),
            &source_name,
            &options,
            encode_all_as_png,
            true,
        )
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn validate_ico_file(
    path: String,
    expected_sizes: Option<Vec<u32>>,
) -> Result<IcoValidationReport, AppError> {
    tokio::task::spawn_blocking(move || {
        let bytes = std::fs::read(&path)
            .map_err(|e| AppError::Io(format!("No se pudo leer '{}': {e}", path)))?;
        validate_ico_bytes(&bytes, expected_sizes.as_deref())
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn refresh_windows_icon_cache() -> Result<String, AppError> {
    tokio::task::spawn_blocking(refresh_windows_icon_cache_blocking)
        .await
        .map_err(|e| AppError::Io(e.to_string()))?
}

#[cfg(target_os = "windows")]
fn refresh_windows_icon_cache_blocking() -> Result<String, AppError> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let _ = Command::new("ie4uinit.exe")
        .arg("-ClearIconCache")
        .creation_flags(CREATE_NO_WINDOW)
        .status();

    let status = Command::new("ie4uinit.exe")
        .arg("-show")
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| AppError::Io(format!("No se pudo ejecutar ie4uinit.exe: {e}")))?;

    if !status.success() {
        return Err(AppError::Io(format!(
            "ie4uinit.exe -show devolvió el código {status}."
        )));
    }

    Ok("Caché de iconos de Windows actualizada (ie4uinit -show). Si algún acceso directo aún se ve borroso, presiona F5 en el escritorio o reinicia el Explorador de Windows.".to_string())
}

#[cfg(not(target_os = "windows"))]
fn refresh_windows_icon_cache_blocking() -> Result<String, AppError> {
    Ok("La actualización de caché de iconos solo es necesaria en Windows.".to_string())
}

#[tauri::command]
pub async fn scan_folder_images(folder_path: String) -> Result<Vec<String>, AppError> {
    tokio::task::spawn_blocking(move || scan_supported_images(Path::new(&folder_path)))
        .await
        .map_err(|e| AppError::Io(e.to_string()))?
}

#[tauri::command]
pub async fn start_batch_conversion(
    config: BatchJobConfig,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BatchSummary, AppError> {
    let cancel_flag = state.batch_cancel_flag.clone();
    let encode_all_as_png = state
        .settings
        .lock()
        .map(|s| s.encode_all_as_png)
        .unwrap_or(false);

    tokio::task::spawn_blocking(move || {
        run_batch_job(
            config,
            encode_all_as_png,
            cancel_flag,
            true,
            move |event| {
                let _ = app.emit("batch-progress", &event);
            },
        )
    })
    .await
    .map_err(|e| AppError::Batch(e.to_string()))?
}

#[tauri::command]
pub async fn cancel_batch_conversion(state: State<'_, AppState>) -> Result<(), AppError> {
    state.batch_cancel_flag.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub async fn get_history() -> Result<Vec<HistoryEntry>, AppError> {
    tokio::task::spawn_blocking(load_history)
        .await
        .map_err(|e| AppError::Settings(e.to_string()))?
}

#[tauri::command]
pub async fn remove_history_item(id: String) -> Result<Vec<HistoryEntry>, AppError> {
    tokio::task::spawn_blocking(move || delete_history_entry(&id))
        .await
        .map_err(|e| AppError::Settings(e.to_string()))?
}

#[tauri::command]
pub async fn clear_all_history() -> Result<(), AppError> {
    tokio::task::spawn_blocking(clear_history)
        .await
        .map_err(|e| AppError::Settings(e.to_string()))?
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, AppError> {
    state
        .settings
        .lock()
        .map(|s| s.clone())
        .map_err(|_| AppError::Settings("No se pudo acceder a la configuración.".to_string()))
}

#[tauri::command]
pub async fn update_settings(
    settings: AppSettings,
    state: State<'_, AppState>,
) -> Result<AppSettings, AppError> {
    let saved = tokio::task::spawn_blocking(move || save_settings(&settings))
        .await
        .map_err(|e| AppError::Settings(e.to_string()))??;
    *state
        .settings
        .lock()
        .map_err(|_| AppError::Settings("No se pudo actualizar el estado de configuración.".to_string()))? =
        saved.clone();
    Ok(saved)
}

#[tauri::command]
pub async fn get_macosicons_status(
    state: State<'_, AppState>,
) -> Result<MacOsIconsCapabilityStatus, AppError> {
    let api_key = state
        .settings
        .lock()
        .ok()
        .and_then(|s| s.macosicons_api_key.clone());
    Ok(get_capability_status(api_key.as_deref()))
}

#[tauri::command]
pub async fn search_macosicons(
    query: String,
    limit: Option<u32>,
    page: Option<u32>,
    state: State<'_, AppState>,
) -> Result<MacOsIconsSearchResult, AppError> {
    let api_key = state
        .settings
        .lock()
        .ok()
        .and_then(|s| s.macosicons_api_key.clone())
        .unwrap_or_default();
    search_icons(&query, &api_key, limit.unwrap_or(18), page.unwrap_or(1)).await
}

#[tauri::command]
pub async fn download_macosicon_and_load(
    url: String,
    app_name: String,
    state: State<'_, AppState>,
) -> Result<LoadImageResponse, AppError> {
    let path: PathBuf = download_icon_to_cache(&url, &app_name).await?;
    let session_arc = state.session.clone();
    tokio::task::spawn_blocking(move || {
        let (session, icns_inspection) = load_from_path(&path)?;
        let source_info = session.source_info.clone();
        let source_preview_data_url = build_source_preview(&session.active_image)?;
        *session_arc.lock().map_err(|_| AppError::Io("Estado interno bloqueado.".to_string()))? =
            Some(session);
        Ok(LoadImageResponse {
            source_info,
            icns_inspection,
            source_preview_data_url,
        })
    })
    .await
    .map_err(|e| AppError::Io(e.to_string()))?
}
