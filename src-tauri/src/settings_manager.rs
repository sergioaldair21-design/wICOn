use std::fs;
use std::path::{Path, PathBuf};

use crate::error::AppError;
use crate::file_manager::write_bytes_safely;
use crate::models::{AppSettings, CURRENT_SETTINGS_SCHEMA_VERSION, STANDARD_RESOLUTIONS};

const APP_DIR_NAME: &str = "WindowsIconStudio";
const SETTINGS_FILE_NAME: &str = "settings.json";
const LEGACY_V1_FULL_RESOLUTIONS: [u32; 7] = [16, 24, 32, 48, 64, 128, 256];

fn settings_file_path() -> PathBuf {
    dirs::config_dir()
        .or_else(dirs::data_local_dir)
        .unwrap_or_else(std::env::temp_dir)
        .join(APP_DIR_NAME)
        .join(SETTINGS_FILE_NAME)
}

pub fn load_settings() -> AppSettings {
    load_settings_from(&settings_file_path()).unwrap_or_default()
}

pub fn load_settings_from(path: &Path) -> Result<AppSettings, AppError> {
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    let content = fs::read_to_string(path)
        .map_err(|err| AppError::Settings(format!("No se pudo leer settings.json: {err}")))?;
    let mut settings: AppSettings = serde_json::from_str(&content)
        .map_err(|err| AppError::Settings(format!("Configuración inválida: {err}")))?;

    // Ensure at least one valid standard resolution is always present.
    settings
        .default_resolutions
        .retain(|r| STANDARD_RESOLUTIONS.contains(r));
    if settings.default_resolutions.is_empty() {
        settings.default_resolutions = STANDARD_RESOLUTIONS.to_vec();
    }

    if settings.settings_schema_version < CURRENT_SETTINGS_SCHEMA_VERSION {
        settings.encode_all_as_png = false;

        let mut normalized_res = settings.default_resolutions.clone();
        normalized_res.sort_unstable();
        normalized_res.dedup();
        if normalized_res == LEGACY_V1_FULL_RESOLUTIONS {
            settings.default_resolutions = STANDARD_RESOLUTIONS.to_vec();
        }

        settings.settings_schema_version = CURRENT_SETTINGS_SCHEMA_VERSION;
        let _ = save_settings_to(path, &settings);
    }

    Ok(settings)
}

pub fn save_settings(settings: &AppSettings) -> Result<AppSettings, AppError> {
    let mut normalized = settings.clone();
    normalized.settings_schema_version = CURRENT_SETTINGS_SCHEMA_VERSION;
    normalized
        .default_resolutions
        .retain(|r| STANDARD_RESOLUTIONS.contains(r));
    normalized.default_resolutions.sort_unstable();
    normalized.default_resolutions.dedup();
    if normalized.default_resolutions.is_empty() {
        normalized.default_resolutions = STANDARD_RESOLUTIONS.to_vec();
    }
    if let Some(ref key) = normalized.macosicons_api_key {
        let trimmed = key.trim();
        normalized.macosicons_api_key = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        };
    }

    save_settings_to(&settings_file_path(), &normalized)?;
    Ok(normalized)
}

pub fn save_settings_to(path: &Path, settings: &AppSettings) -> Result<(), AppError> {
    if let Some(parent) = path.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent)?;
        }
    }
    let json = serde_json::to_string_pretty(settings)
        .map_err(|err| AppError::Settings(format!("Error serializando configuración: {err}")))?;
    write_bytes_safely(path, json.as_bytes())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{FitMode, ResizeAlgorithm, ThemeMode};

    #[test]
    fn roundtrips_settings_with_sanitized_resolutions() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let cfg = AppSettings {
            theme: ThemeMode::Light,
            default_output_dir: Some("/tmp/out".to_string()),
            default_resolutions: vec![256, 16, 48, 999],
            default_algorithm: ResizeAlgorithm::Bicubic,
            default_fit_mode: FitMode::Cover,
            encode_all_as_png: true,
            overwrite_existing_files: true,
            macosicons_api_key: Some("  ".to_string()),
            auto_calibrate_on_import: false,
            default_sharpen: 0.6,
            default_adaptive_sharpen: true,
            default_edge_crispness: 0.3,
            default_linear_light: true,
            auto_check_updates: false,
            auto_install_updates: false,
            settings_schema_version: CURRENT_SETTINGS_SCHEMA_VERSION,
        };
        save_settings_to(&file, &cfg).unwrap();
        let loaded = load_settings_from(&file).unwrap();
        assert_eq!(loaded.theme, ThemeMode::Light);
        assert_eq!(loaded.default_resolutions, vec![256, 16, 48]);
        assert_eq!(loaded.default_algorithm, ResizeAlgorithm::Bicubic);
        assert!(loaded.encode_all_as_png);
        assert_eq!(loaded.settings_schema_version, CURRENT_SETTINGS_SCHEMA_VERSION);
        assert!(!loaded.auto_calibrate_on_import);
        assert!((loaded.default_sharpen - 0.6).abs() < 0.001);
        assert!(!loaded.auto_check_updates);
        assert!(!loaded.auto_install_updates);
    }

    #[test]
    fn deserializes_legacy_v1_settings_with_sharpness_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let legacy_json = r#"{
            "theme": "dark",
            "defaultOutputDir": null,
            "defaultResolutions": [16, 32, 48, 256],
            "defaultAlgorithm": "lanczos",
            "defaultFitMode": "contain",
            "encodeAllAsPng": true,
            "overwriteExistingFiles": false,
            "macosiconsApiKey": null
        }"#;
        fs::write(&file, legacy_json).unwrap();
        let loaded = load_settings_from(&file).unwrap();
        assert!(!loaded.encode_all_as_png);
        assert_eq!(loaded.settings_schema_version, CURRENT_SETTINGS_SCHEMA_VERSION);
        assert_eq!(loaded.default_resolutions, vec![16, 32, 48, 256]);
        assert!(loaded.auto_calibrate_on_import);
        assert!(loaded.default_adaptive_sharpen);
        assert!(loaded.default_linear_light);
        assert!((loaded.default_sharpen - 0.45).abs() < 0.001);
        assert!((loaded.default_edge_crispness - 0.25).abs() < 0.001);
        assert!(loaded.auto_check_updates);
        assert!(!loaded.auto_install_updates);
    }

    #[test]
    fn migrates_legacy_v1_full_resolutions_and_all_png_flag() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let legacy_json = r#"{
            "theme": "dark",
            "defaultOutputDir": null,
            "defaultResolutions": [16, 24, 32, 48, 64, 128, 256],
            "defaultAlgorithm": "lanczos",
            "defaultFitMode": "contain",
            "encodeAllAsPng": true,
            "overwriteExistingFiles": false,
            "macosiconsApiKey": null
        }"#;
        fs::write(&file, legacy_json).unwrap();
        let loaded = load_settings_from(&file).unwrap();
        assert!(!loaded.encode_all_as_png);
        assert_eq!(loaded.settings_schema_version, CURRENT_SETTINGS_SCHEMA_VERSION);
        assert_eq!(loaded.default_resolutions, STANDARD_RESOLUTIONS.to_vec());
    }
}
