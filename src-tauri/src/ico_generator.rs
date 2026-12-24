use std::io::Cursor;

use ico::{IconDir, IconDirEntry, IconImage, ResourceType};
use image::RgbaImage;

use crate::error::AppError;
use crate::models::{IcoEntryReport, IcoValidationReport};

/// Encodes individual square `RgbaImage` frames into a valid multi-resolution
/// Windows `.ico` binary buffer.
///
/// When `encode_all_as_png` is `true` (default), every resolution uses PNG
/// compression inside the ICO container to preserve full 32-bit alpha and
/// quality across all sizes.
pub fn generate_ico_bytes(
    frames: &[(u32, RgbaImage)],
    encode_all_as_png: bool,
) -> Result<Vec<u8>, AppError> {
    if frames.is_empty() {
        return Err(AppError::Ico(
            "No hay resoluciones para empaquetar en el archivo ICO.".to_string(),
        ));
    }

    let mut ordered: Vec<&(u32, RgbaImage)> = frames.iter().collect();
    ordered.sort_by_key(|(size, _)| *size);

    let mut icon_dir = IconDir::new(ResourceType::Icon);
    let mut last_size: Option<u32> = None;

    for (size, img) in ordered {
        if *size == 0 || *size > 256 {
            return Err(AppError::Ico(format!(
                "Resolución ICO no compatible: {size}px (máximo Windows estándar: 256px)."
            )));
        }
        if img.width() != *size || img.height() != *size {
            return Err(AppError::Ico(format!(
                "Las dimensiones de la imagen ({}x{}) no coinciden con la resolución esperada ({size}x{size}).",
                img.width(),
                img.height()
            )));
        }
        if last_size == Some(*size) {
            continue;
        }
        last_size = Some(*size);

        let icon_image = IconImage::from_rgba_data(*size, *size, img.clone().into_raw());
        let entry = if encode_all_as_png || *size >= 64 {
            IconDirEntry::encode_as_png(&icon_image)
        } else {
            IconDirEntry::encode_as_bmp(&icon_image)
        }
        .map_err(|err| AppError::Ico(format!("Error codificando capa {size}x{size}: {err}")))?;

        icon_dir.add_entry(entry);
    }

    let mut buffer = Vec::new();
    icon_dir
        .write(&mut buffer)
        .map_err(|err| AppError::Ico(format!("Error escribiendo contenedor ICO: {err}")))?;

    Ok(buffer)
}

/// Parses and validates an `.ico` buffer ensuring every embedded entry decodes
/// cleanly, checking PNG encoding, dimensions, alpha channel, and expected sizes.
pub fn validate_ico_bytes(
    bytes: &[u8],
    expected_sizes: Option<&[u32]>,
) -> Result<IcoValidationReport, AppError> {
    let icon_dir = IconDir::read(Cursor::new(bytes))
        .map_err(|err| AppError::Ico(format!("Validación ICO fallida: {err}")))?;

    if icon_dir.resource_type() != ResourceType::Icon {
        return Err(AppError::Ico(
            "El archivo no es un recurso ICO válido.".to_string(),
        ));
    }

    let mut entries = Vec::with_capacity(icon_dir.entries().len());
    let mut warnings = Vec::new();
    let mut all_png_encoded = true;
    let mut has_transparency = false;
    let mut present_sizes = Vec::new();
    let mut is_valid = !icon_dir.entries().is_empty();

    if icon_dir.entries().is_empty() {
        warnings.push("El archivo ICO no contiene ninguna imagen.".to_string());
    }

    for entry in icon_dir.entries() {
        let is_png = entry.is_png();
        if !is_png {
            all_png_encoded = false;
        }
        let width = entry.width();
        let height = entry.height();
        present_sizes.push(width);

        let entry_has_alpha = match entry.decode() {
            Ok(decoded) => {
                if decoded.width() != width || decoded.height() != height {
                    is_valid = false;
                    warnings.push(format!(
                        "Discrepancia de dimensiones en entrada {width}x{height}."
                    ));
                }
                decoded.rgba_data().as_chunks::<4>().0.iter().any(|px| px[3] < 255)
            }
            Err(err) => {
                is_valid = false;
                warnings.push(format!(
                    "Error al decodificar la entrada {width}x{height}: {err}"
                ));
                false
            }
        };

        if entry_has_alpha {
            has_transparency = true;
        }

        entries.push(IcoEntryReport {
            width,
            height,
            is_png,
            bits_per_pixel: entry.bits_per_pixel(),
            byte_size: entry.data().len(),
            has_alpha: entry_has_alpha,
        });
    }

    let mut missing_expected_sizes = Vec::new();
    if let Some(expected) = expected_sizes {
        for &size in expected {
            if !present_sizes.contains(&size) {
                missing_expected_sizes.push(size);
                is_valid = false;
            }
        }
        if !missing_expected_sizes.is_empty() {
            warnings.push(format!(
                "Faltan resoluciones esperadas: {:?}",
                missing_expected_sizes
            ));
        }
    }

    Ok(IcoValidationReport {
        is_valid,
        entry_count: entries.len(),
        all_png_encoded,
        has_transparency,
        missing_expected_sizes,
        entries,
        warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::STANDARD_RESOLUTIONS;
    use image::Rgba;

    #[test]
    fn generates_and_validates_seven_resolution_png_ico() {
        let mut frames = Vec::new();
        for &size in &STANDARD_RESOLUTIONS {
            let mut img = RgbaImage::from_pixel(size, size, Rgba([59, 130, 246, 255]));
            // Leave top-left pixel transparent to verify alpha preservation.
            img.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
            frames.push((size, img));
        }

        let ico_bytes = generate_ico_bytes(&frames, true).unwrap();
        let report = validate_ico_bytes(&ico_bytes, Some(&STANDARD_RESOLUTIONS)).unwrap();

        assert!(report.is_valid);
        assert_eq!(report.entry_count, 7);
        assert!(report.all_png_encoded);
        assert!(report.has_transparency);
        assert!(report.missing_expected_sizes.is_empty());
        let sizes: Vec<u32> = report.entries.iter().map(|e| e.width).collect();
        assert_eq!(sizes, STANDARD_RESOLUTIONS.to_vec());
        for entry in &report.entries {
            assert!(entry.is_png);
            assert!(entry.has_alpha);
            assert_eq!(entry.width, entry.height);
        }
    }

    #[test]
    fn rejects_empty_or_oversized_ico_requests() {
        assert!(generate_ico_bytes(&[], true).is_err());
        let big = RgbaImage::new(512, 512);
        assert!(generate_ico_bytes(&[(512, big)], true).is_err());
    }
}
