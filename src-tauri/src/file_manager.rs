use std::fs;
use std::path::{Path, PathBuf};

use crate::error::AppError;
use crate::models::{ExportFormat, HistoryEntry};

const APP_DIR_NAME: &str = "WindowsIconStudio";
const HISTORY_FILE_NAME: &str = "history.json";
const MAX_HISTORY_ITEMS: usize = 200;

/// Supported input image extensions (lowercase, without leading dot).
pub const SUPPORTED_EXTENSIONS: [&str; 9] = [
    "png", "jpg", "jpeg", "webp", "svg", "svgz", "icns", "bmp", "tiff",
];

pub fn is_supported_extension(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    SUPPORTED_EXTENSIONS.contains(&ext.as_str()) || ext == "tif" || ext == "ico"
}

/// Replaces characters disallowed in Windows filenames.
pub fn sanitize_file_stem(name: &str) -> String {
    let invalid = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    let cleaned: String = name
        .chars()
        .map(|c| {
            if invalid.contains(&c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.');
    if trimmed.is_empty() {
        "icono".to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn format_extension(format: ExportFormat) -> &'static str {
    match format {
        ExportFormat::Ico => "ico",
        ExportFormat::Png | ExportFormat::PngTransparent => "png",
    }
}

/// Resolves an output path inside `output_dir`, preserving the original stem.
/// When `overwrite` is false and the file exists, appends ` (1)`, ` (2)`, etc.
pub fn resolve_output_path(
    output_dir: &Path,
    input_path: &Path,
    format: ExportFormat,
    overwrite: bool,
) -> PathBuf {
    let raw_stem = input_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("icono");
    let stem = sanitize_file_stem(raw_stem);
    let ext = format_extension(format);

    let base = output_dir.join(format!("{stem}.{ext}"));
    if overwrite || !base.exists() {
        return base;
    }

    for counter in 1..=9999 {
        let candidate = output_dir.join(format!("{stem} ({counter}).{ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }

    output_dir.join(format!("{stem}-{}.{ext}", uuid::Uuid::new_v4()))
}

/// Recursively-free single-level scan of a directory returning supported image paths.
pub fn scan_supported_images(dir: &Path) -> Result<Vec<String>, AppError> {
    if !dir.is_dir() {
        return Err(AppError::Io(format!(
            "La ruta '{}' no es una carpeta válida.",
            dir.display()
        )));
    }
    let mut paths = Vec::new();
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if path.is_file() && is_supported_extension(&path) {
            paths.push(path.to_string_lossy().to_string());
        }
    }
    paths.sort();
    Ok(paths)
}

/// Writes bytes safely (write temp file in same directory, then rename).
pub fn write_bytes_safely(output_path: &Path, bytes: &[u8]) -> Result<u64, AppError> {
    if let Some(parent) = output_path.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent)?;
        }
    }
    let temp_name = format!(
        ".{}.{}.tmp",
        output_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("icon"),
        uuid::Uuid::new_v4()
    );
    let temp_path = output_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(temp_name);

    fs::write(&temp_path, bytes)?;
    if let Err(rename_err) = fs::rename(&temp_path, output_path) {
        // On Windows, `rename` fails if destination already exists; fallback to remove + rename.
        if output_path.exists() {
            let _ = fs::remove_file(output_path);
            if let Err(err2) = fs::rename(&temp_path, output_path) {
                let _ = fs::remove_file(&temp_path);
                return Err(AppError::Io(format!(
                    "No se pudo guardar '{}': {err2}",
                    output_path.display()
                )));
            }
        } else {
            let _ = fs::remove_file(&temp_path);
            return Err(AppError::Io(format!(
                "No se pudo guardar '{}': {rename_err}",
                output_path.display()
            )));
        }
    }

    let size = fs::metadata(output_path)?.len();
    Ok(size)
}

pub fn app_data_dir() -> PathBuf {
    dirs::data_local_dir()
        .or_else(dirs::config_dir)
        .unwrap_or_else(std::env::temp_dir)
        .join(APP_DIR_NAME)
}

fn history_file_path() -> PathBuf {
    app_data_dir().join(HISTORY_FILE_NAME)
}

pub fn load_history() -> Result<Vec<HistoryEntry>, AppError> {
    load_history_from(&history_file_path())
}

pub fn load_history_from(path: &Path) -> Result<Vec<HistoryEntry>, AppError> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(path)
        .map_err(|err| AppError::Settings(format!("No se pudo leer el historial: {err}")))?;
    if content.trim().is_empty() {
        return Ok(Vec::new());
    }
    serde_json::from_str(&content)
        .map_err(|err| AppError::Settings(format!("Historial corrupto: {err}")))
}

pub fn save_history(entries: &[HistoryEntry]) -> Result<(), AppError> {
    save_history_to(&history_file_path(), entries)
}

pub fn save_history_to(path: &Path, entries: &[HistoryEntry]) -> Result<(), AppError> {
    if let Some(parent) = path.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent)?;
        }
    }
    let json = serde_json::to_string_pretty(entries)
        .map_err(|err| AppError::Settings(format!("Error serializando historial: {err}")))?;
    write_bytes_safely(path, json.as_bytes())?;
    Ok(())
}

pub fn append_history_entry(entry: HistoryEntry) -> Result<(), AppError> {
    let path = history_file_path();
    let mut entries = load_history_from(&path).unwrap_or_default();
    entries.insert(0, entry);
    entries.truncate(MAX_HISTORY_ITEMS);
    save_history_to(&path, &entries)
}

pub fn delete_history_entry(id: &str) -> Result<Vec<HistoryEntry>, AppError> {
    let path = history_file_path();
    let mut entries = load_history_from(&path)?;
    entries.retain(|e| e.id != id);
    save_history_to(&path, &entries)?;
    Ok(entries)
}

pub fn clear_history() -> Result<(), AppError> {
    save_history_to(&history_file_path(), &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_windows_forbidden_chars() {
        assert_eq!(sanitize_file_stem("My:App*Icon?<>|\"/\\"), "My_App_Icon_______");
        assert_eq!(sanitize_file_stem("   ...  "), "icono");
    }

    #[test]
    fn resolves_unique_output_paths_when_overwrite_false() {
        let dir = tempfile::tempdir().unwrap();
        let input = Path::new("/tmp/Finder.icns");
        let first = resolve_output_path(dir.path(), input, ExportFormat::Ico, false);
        assert_eq!(first.file_name().unwrap(), "Finder.ico");
        fs::write(&first, b"test").unwrap();

        let second = resolve_output_path(dir.path(), input, ExportFormat::Ico, false);
        assert_eq!(second.file_name().unwrap(), "Finder (1).ico");

        let overwrite = resolve_output_path(dir.path(), input, ExportFormat::Ico, true);
        assert_eq!(overwrite.file_name().unwrap(), "Finder.ico");
    }
}
