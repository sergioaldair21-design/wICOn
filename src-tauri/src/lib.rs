pub mod batch_processor;
pub mod commands;
pub mod error;
pub mod export_manager;
pub mod file_manager;
pub mod icns_reader;
pub mod ico_generator;
pub mod image_processor;
pub mod macosicons_integration;
pub mod models;
pub mod resize_engine;
pub mod settings_manager;
pub mod svg_processor;

use commands::AppState;
use settings_manager::load_settings;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_settings = load_settings();
    let app_state = AppState::new(initial_settings);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            Ok(())
        })
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::load_image_from_path,
            commands::load_image_from_bytes,
            commands::select_icns_source,
            commands::clear_active_image,
            commands::render_preview,
            commands::auto_calibrate_icon,
            commands::export_icon,
            commands::validate_ico_file,
            commands::refresh_windows_icon_cache,
            commands::scan_folder_images,
            commands::start_batch_conversion,
            commands::cancel_batch_conversion,
            commands::get_history,
            commands::remove_history_item,
            commands::clear_all_history,
            commands::get_settings,
            commands::update_settings,
            commands::get_macosicons_status,
            commands::search_macosicons,
            commands::download_macosicon_and_load,
        ])
        .run(tauri::generate_context!())
        .expect("Error ejecutando Windows Icon Studio");
}
