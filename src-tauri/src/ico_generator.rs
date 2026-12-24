use std::io::Cursor;

use ico::{IconDir, ResourceType};
use image::RgbaImage;

use crate::error::AppError;
use crate::image_processor::encode_rgba_to_png_bytes;
use crate::models::{IcoEntryReport, IcoValidationReport};

/// Encodes an `RgbaImage` as an ICO-compatible 32-bit BGRA uncompressed DIB
/// (`BITMAPINFOHEADER` with doubled `biHeight`, bottom-up XOR pixels, and a
/// DWORD-aligned bottom-up 1-bit AND transparency mask).
fn encode_ico_dib_32bpp(img: &RgbaImage) -> Vec<u8> {
    let w = img.width();
    let h = img.height();
    let xor_size = (w * h * 4) as usize;
    let and_row_stride = (w.div_ceil(32) * 4) as usize;
    let and_size = and_row_stride * (h as usize);

    let mut dib = Vec::with_capacity(40 + xor_size + and_size);

    // BITMAPINFOHEADER (40 bytes, little-endian)
    dib.extend_from_slice(&40u32.to_le_bytes()); // biSize
    dib.extend_from_slice(&(w as i32).to_le_bytes()); // biWidth
    dib.extend_from_slice(&((h * 2) as i32).to_le_bytes()); // biHeight (XOR + AND)
    dib.extend_from_slice(&1u16.to_le_bytes()); // biPlanes
    dib.extend_from_slice(&32u16.to_le_bytes()); // biBitCount
    dib.extend_from_slice(&0u32.to_le_bytes()); // biCompression (BI_RGB)
    dib.extend_from_slice(&((xor_size + and_size) as u32).to_le_bytes()); // biSizeImage
    dib.extend_from_slice(&0i32.to_le_bytes()); // biXPelsPerMeter
    dib.extend_from_slice(&0i32.to_le_bytes()); // biYPelsPerMeter
    dib.extend_from_slice(&0u32.to_le_bytes()); // biClrUsed
    dib.extend_from_slice(&0u32.to_le_bytes()); // biClrImportant

    // Bottom-up 32-bit BGRA XOR bitmap (preserve RGB for semi-transparent pixels).
    for y in (0..h).rev() {
        for x in 0..w {
            let [r, g, b, a] = img.get_pixel(x, y).0;
            if a == 0 {
                dib.extend_from_slice(&[0, 0, 0, 0]);
            } else {
                dib.extend_from_slice(&[b, g, r, a]);
            }
        }
    }

    // Bottom-up 1-bit AND mask (1 = transparent when alpha == 0, 0 = opaque/semi-transparent).
    for y in (0..h).rev() {
        let mut row = vec![0u8; and_row_stride];
        for x in 0..w {
            if img.get_pixel(x, y)[3] == 0 {
                row[(x / 8) as usize] |= 0x80u8 >> (x % 8);
            }
        }
        dib.extend_from_slice(&row);
    }

    dib
}

/// Encodes individual square `RgbaImage` frames into a spec-compliant
/// multi-resolution Windows `.ico` binary buffer.
///
/// When `encode_all_as_png` is `false` (Windows standard default), layers below
/// `256px` are stored as uncompressed 32-bit BGRA DIB + 1-bit AND mask, and
/// `256×256` is stored as PNG. Every `ICONDIRENTRY` writes `bColorCount = 0`,
/// `wPlanes = 1`, and `wBitCount = 32`.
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

    let mut payloads: Vec<(u32, Vec<u8>)> = Vec::with_capacity(ordered.len());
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

        let payload = if encode_all_as_png || *size == 256 {
            encode_rgba_to_png_bytes(img)
                .map_err(|err| AppError::Ico(format!("Error codificando capa {size}x{size}: {err}")))?
        } else {
            encode_ico_dib_32bpp(img)
        };

        payloads.push((*size, payload));
    }

    let header_len = 6usize
        .checked_add(
            payloads
                .len()
                .checked_mul(16)
                .ok_or_else(|| AppError::Ico("Desbordamiento en cabecera ICO.".to_string()))?,
        )
        .ok_or_else(|| AppError::Ico("Desbordamiento en cabecera ICO.".to_string()))?;
    let total_payload_len: usize = payloads.iter().map(|(_, p)| p.len()).sum();
    let mut buffer = Vec::with_capacity(header_len + total_payload_len);

    // ICONDIR (6 bytes, little-endian)
    buffer.extend_from_slice(&0u16.to_le_bytes()); // idReserved
    buffer.extend_from_slice(&1u16.to_le_bytes()); // idType (1 = icon)
    buffer.extend_from_slice(&(payloads.len() as u16).to_le_bytes()); // idCount

    let mut offset = u32::try_from(header_len)
        .map_err(|_| AppError::Ico("El tamaño del directorio ICO excede u32.".to_string()))?;

    // ICONDIRENTRY table (16 bytes each, little-endian)
    for (size, payload) in &payloads {
        let dim = if *size == 256 { 0u8 } else { *size as u8 };
        let byte_len = u32::try_from(payload.len())
            .map_err(|_| AppError::Ico(format!("Capa {size}x{size} excede el límite de 4 GB.")))?;
        buffer.push(dim); // bWidth
        buffer.push(dim); // bHeight
        buffer.push(0u8); // bColorCount
        buffer.push(0u8); // bReserved
        buffer.extend_from_slice(&1u16.to_le_bytes()); // wPlanes
        buffer.extend_from_slice(&32u16.to_le_bytes()); // wBitCount
        buffer.extend_from_slice(&byte_len.to_le_bytes()); // dwBytesInRes
        buffer.extend_from_slice(&offset.to_le_bytes()); // dwImageOffset

        offset = offset
            .checked_add(byte_len)
            .ok_or_else(|| AppError::Ico("El archivo ICO excede el límite de 4 GB.".to_string()))?;
    }

    for (_, payload) in payloads {
        buffer.extend_from_slice(&payload);
    }

    Ok(buffer)
}

/// Parses and validates an `.ico` buffer ensuring every embedded entry decodes
/// cleanly, checking PNG/DIB encoding, directory headers, dimensions, alpha channel,
/// and expected sizes.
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

    let has_raw_dir = bytes.len() >= 6 + 16 * icon_dir.entries().len();

    for (idx, entry) in icon_dir.entries().iter().enumerate() {
        let is_png = entry.is_png();
        if !is_png {
            all_png_encoded = false;
        }
        let width = entry.width();
        let height = entry.height();
        let bpp = entry.bits_per_pixel();
        present_sizes.push(width);

        if has_raw_dir {
            let base = 6 + idx * 16;
            let b_color_count = bytes[base + 2];
            let w_planes = u16::from_le_bytes([bytes[base + 4], bytes[base + 5]]);
            if bpp == 32 && b_color_count != 0 {
                warnings.push(format!(
                    "Entrada {width}x{height} de 32 bits declara bColorCount={b_color_count} (esperado 0)."
                ));
            }
            if w_planes > 1 {
                warnings.push(format!(
                    "Entrada {width}x{height} declara wPlanes={w_planes} (esperado 1)."
                ));
            }
        }

        let entry_has_alpha = match entry.decode() {
            Ok(decoded) => {
                if decoded.width() != width || decoded.height() != height {
                    is_valid = false;
                    warnings.push(format!(
                        "Discrepancia de dimensiones en entrada {width}x{height}."
                    ));
                }
                decoded
                    .rgba_data()
                    .as_chunks::<4>()
                    .0
                    .iter()
                    .any(|px| px[3] < 255)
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
            bits_per_pixel: bpp,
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

    fn build_standard_test_frames() -> Vec<(u32, RgbaImage)> {
        let mut frames = Vec::new();
        for &size in &STANDARD_RESOLUTIONS {
            let mut img = RgbaImage::from_pixel(size, size, Rgba([59, 130, 246, 255]));
            // Fully transparent pixel to check AND mask bit = 1.
            img.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
            // Semi-transparent pixel to verify RGB & alpha preservation without AND-mask stripping.
            img.put_pixel(1, 0, Rgba([255, 255, 255, 128]));
            frames.push((size, img));
        }
        frames
    }

    fn assert_standard_dir_headers(ico_bytes: &[u8], expected_count: usize) {
        assert_eq!(u16::from_le_bytes([ico_bytes[0], ico_bytes[1]]), 0);
        assert_eq!(u16::from_le_bytes([ico_bytes[2], ico_bytes[3]]), 1);
        assert_eq!(
            u16::from_le_bytes([ico_bytes[4], ico_bytes[5]]) as usize,
            expected_count
        );
        for idx in 0..expected_count {
            let base = 6 + idx * 16;
            assert_eq!(ico_bytes[base + 2], 0, "bColorCount must be 0");
            assert_eq!(ico_bytes[base + 3], 0, "bReserved must be 0");
            assert_eq!(
                u16::from_le_bytes([ico_bytes[base + 4], ico_bytes[base + 5]]),
                1,
                "wPlanes must be 1"
            );
            assert_eq!(
                u16::from_le_bytes([ico_bytes[base + 6], ico_bytes[base + 7]]),
                32,
                "wBitCount must be 32"
            );
        }
    }

    #[test]
    fn generates_and_validates_windows_standard_hybrid_ico() {
        let frames = build_standard_test_frames();
        let ico_bytes = generate_ico_bytes(&frames, false).unwrap();
        let report = validate_ico_bytes(&ico_bytes, Some(&STANDARD_RESOLUTIONS)).unwrap();

        assert!(report.is_valid);
        assert_eq!(report.entry_count, STANDARD_RESOLUTIONS.len());
        assert!(!report.all_png_encoded);
        assert!(report.has_transparency);
        assert!(report.missing_expected_sizes.is_empty());
        assert!(report.warnings.is_empty(), "unexpected warnings: {:?}", report.warnings);

        let sizes: Vec<u32> = report.entries.iter().map(|e| e.width).collect();
        assert_eq!(sizes, STANDARD_RESOLUTIONS.to_vec());
        for entry in &report.entries {
            assert_eq!(entry.width, entry.height);
            assert_eq!(entry.bits_per_pixel, 32);
            assert!(entry.has_alpha);
            if entry.width < 256 {
                assert!(!entry.is_png, "expected DIB for {}px", entry.width);
            } else {
                assert!(entry.is_png, "expected PNG for 256px");
            }
        }

        assert_standard_dir_headers(&ico_bytes, STANDARD_RESOLUTIONS.len());

        // Verify pixel round-trip across every entry via `ico` crate.
        let icon_dir = IconDir::read(Cursor::new(&ico_bytes)).unwrap();
        for entry in icon_dir.entries() {
            let decoded = entry.decode().unwrap();
            let rgba = decoded.rgba_data();
            let w = decoded.width() as usize;
            assert_eq!(rgba[3], 0, "transparent (0,0) lost for {}px", w);
            assert_eq!(
                &rgba[4..8],
                &[255, 255, 255, 128],
                "semi-transparent (1,0) altered for {}px",
                w
            );
            let interior = (2 * w + 2) * 4;
            assert_eq!(
                &rgba[interior..interior + 4],
                &[59, 130, 246, 255],
                "interior (2,2) altered for {}px",
                w
            );
        }

        // Verify compatibility with the `image` crate's ICO decoder.
        let decoded_img =
            image::load_from_memory_with_format(&ico_bytes, image::ImageFormat::Ico).unwrap();
        assert_eq!(decoded_img.width(), decoded_img.height());
    }

    #[test]
    fn generates_and_validates_all_png_ico() {
        let frames = build_standard_test_frames();
        let ico_bytes = generate_ico_bytes(&frames, true).unwrap();
        let report = validate_ico_bytes(&ico_bytes, Some(&STANDARD_RESOLUTIONS)).unwrap();

        assert!(report.is_valid);
        assert_eq!(report.entry_count, STANDARD_RESOLUTIONS.len());
        assert!(report.all_png_encoded);
        assert!(report.has_transparency);
        assert!(report.missing_expected_sizes.is_empty());
        assert!(report.warnings.is_empty(), "unexpected warnings: {:?}", report.warnings);

        for entry in &report.entries {
            assert!(entry.is_png);
            assert_eq!(entry.bits_per_pixel, 32);
            assert!(entry.has_alpha);
            assert_eq!(entry.width, entry.height);
        }

        assert_standard_dir_headers(&ico_bytes, STANDARD_RESOLUTIONS.len());
    }

    #[test]
    fn rejects_empty_or_oversized_ico_requests() {
        assert!(generate_ico_bytes(&[], false).is_err());
        let big = RgbaImage::new(512, 512);
        assert!(generate_ico_bytes(&[(512, big)], false).is_err());
    }
}
