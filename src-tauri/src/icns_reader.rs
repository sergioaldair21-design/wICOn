use std::fs::File;
use std::io::{BufReader, Cursor};
use std::path::Path;

use icns::{IconFamily, IconType, PixelFormat};
use image::{imageops::FilterType, RgbaImage};

use crate::error::AppError;
use crate::image_processor::{has_transparent_pixels, rgba_to_data_url};
use crate::models::{IcnsEntryInfo, IcnsInspectionResult};

/// A decoded ICNS image representation with its metadata.
#[derive(Clone)]
pub struct DecodedIcnsEntry {
    pub info: IcnsEntryInfo,
    pub image: RgbaImage,
}

fn is_modern_rgba32(icon_type: IconType) -> bool {
    matches!(
        icon_type,
        IconType::RGBA32_16x16
            | IconType::RGBA32_16x16_2x
            | IconType::RGBA32_16x16_ARGB
            | IconType::RGBA32_16x16_2x_ARGB
            | IconType::RGBA32_18x18
            | IconType::RGBA32_18x18_2x
            | IconType::RGBA32_24x24
            | IconType::RGBA32_24x24_2x
            | IconType::RGBA32_32x32
            | IconType::RGBA32_32x32_2x
            | IconType::RGBA32_64x64
            | IconType::RGBA32_128x128
            | IconType::RGBA32_128x128_2x
            | IconType::RGBA32_256x256
            | IconType::RGBA32_256x256_2x
            | IconType::RGBA32_512x512
            | IconType::RGBA32_512x512_2x
    )
}

fn make_thumbnail(image: &RgbaImage) -> Result<String, AppError> {
    let max_thumb = 96u32;
    let thumb = if image.width() > max_thumb || image.height() > max_thumb {
        let scale = max_thumb as f32 / image.width().max(image.height()) as f32;
        let tw = (image.width() as f32 * scale).round().max(1.0) as u32;
        let th = (image.height() as f32 * scale).round().max(1.0) as u32;
        image::imageops::resize(image, tw, th, FilterType::Triangle)
    } else {
        image.clone()
    };
    rgba_to_data_url(&thumb)
}

/// Reads and inspects all available image representations inside an ICNS file.
pub fn inspect_icns_file(path: &Path) -> Result<(IcnsInspectionResult, Vec<DecodedIcnsEntry>), AppError> {
    let file = File::open(path).map_err(|e| AppError::Icns(format!("No se pudo abrir '{}': {e}", path.display())))?;
    let reader = BufReader::new(file);
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "icon.icns".to_string());
    inspect_icns_reader(reader, &file_name)
}

/// Reads and inspects all available image representations inside raw ICNS bytes.
pub fn inspect_icns_bytes(
    bytes: &[u8],
    file_name: &str,
) -> Result<(IcnsInspectionResult, Vec<DecodedIcnsEntry>), AppError> {
    inspect_icns_reader(Cursor::new(bytes), file_name)
}

fn inspect_icns_reader<R: std::io::Read>(
    reader: R,
    file_name: &str,
) -> Result<(IcnsInspectionResult, Vec<DecodedIcnsEntry>), AppError> {
    let family = IconFamily::read(reader)
        .map_err(|err| AppError::Icns(format!("Archivo ICNS inválido o corrupto: {err}")))?;

    let available = family.available_icons();
    if available.is_empty() {
        return Err(AppError::Icns(
            "El archivo ICNS no contiene ninguna representación de imagen decodificable."
                .to_string(),
        ));
    }

    let mut warnings = Vec::new();
    let mut raw_entries: Vec<(IconType, RgbaImage, bool)> = Vec::new();

    for icon_type in available {
        match family.get_icon_with_type(icon_type) {
            Ok(decoded) => {
                let rgba_icns = decoded.convert_to(PixelFormat::RGBA);
                let width = rgba_icns.width();
                let height = rgba_icns.height();
                let data = rgba_icns.into_data().into_vec();
                match RgbaImage::from_raw(width, height, data) {
                    Some(img) => {
                        let has_alpha = has_transparent_pixels(&img);
                        raw_entries.push((icon_type, img, has_alpha));
                    }
                    None => warnings.push(format!(
                        "No se pudo reconstruir el búfer RGBA para {} ({width}x{height}).",
                        icon_type.ostype()
                    )),
                }
            }
            Err(err) => {
                warnings.push(format!(
                    "Se omitió la representación {} ({:?}): {err}",
                    icon_type.ostype(),
                    icon_type
                ));
            }
        }
    }

    if raw_entries.is_empty() {
        return Err(AppError::Icns(
            "Ninguna entrada del archivo ICNS pudo decodificarse correctamente.".to_string(),
        ));
    }

    // Prioritize highest quality: largest pixel area, real alpha channel,
    // modern RGBA32 encoding, then retina 2x density.
    raw_entries.sort_by(|a, b| {
        let area_a = (a.1.width() as u64) * (a.1.height() as u64);
        let area_b = (b.1.width() as u64) * (b.1.height() as u64);
        area_b
            .cmp(&area_a)
            .then_with(|| b.2.cmp(&a.2))
            .then_with(|| is_modern_rgba32(b.0).cmp(&is_modern_rgba32(a.0)))
            .then_with(|| b.0.pixel_density().cmp(&a.0.pixel_density()))
    });

    let mut entries = Vec::with_capacity(raw_entries.len());
    let mut infos = Vec::with_capacity(raw_entries.len());

    for (idx, (icon_type, img, has_alpha)) in raw_entries.into_iter().enumerate() {
        let thumbnail_data_url = make_thumbnail(&img)?;
        let info = IcnsEntryInfo {
            index: idx,
            os_type: icon_type.ostype().to_string(),
            icon_type_name: format!("{icon_type:?}"),
            width: img.width(),
            height: img.height(),
            screen_width: icon_type.screen_width(),
            screen_height: icon_type.screen_height(),
            density: icon_type.pixel_density(),
            has_alpha,
            is_recommended: idx == 0,
            thumbnail_data_url,
        };
        infos.push(info.clone());
        entries.push(DecodedIcnsEntry { info, image: img });
    }

    let inspection = IcnsInspectionResult {
        file_name: file_name.to_string(),
        entries: infos,
        recommended_index: 0,
        warnings,
    };

    Ok((inspection, entries))
}

#[cfg(test)]
mod tests {
    use super::*;
    use icns::Image as IcnsImage;
    use image::Rgba;

    fn build_synthetic_icns(sizes: &[(u32, Rgba<u8>)]) -> Vec<u8> {
        let mut family = IconFamily::new();
        for &(size, color) in sizes {
            let mut img = RgbaImage::new(size, size);
            for (x, y, px) in img.enumerate_pixels_mut() {
                // Make corners transparent to test real alpha preservation.
                if (x == 0 && y == 0) || (x + 1 == size && y + 1 == size) {
                    *px = Rgba([0, 0, 0, 0]);
                } else {
                    *px = color;
                }
            }
            let icns_img =
                IcnsImage::from_data(PixelFormat::RGBA, size, size, img.into_raw()).unwrap();
            let icon_type = match size {
                16 => IconType::RGBA32_16x16,
                32 => IconType::RGBA32_32x32,
                128 => IconType::RGBA32_128x128,
                256 => IconType::RGBA32_256x256,
                512 => IconType::RGBA32_512x512,
                1024 => IconType::RGBA32_512x512_2x,
                other => panic!("Unsupported synthetic test size {other}"),
            };
            family.add_icon_with_type(&icns_img, icon_type).unwrap();
        }
        let mut bytes = Vec::new();
        family.write(&mut bytes).unwrap();
        bytes
    }

    #[test]
    fn selects_highest_resolution_entry_over_small_entries() {
        // Put 16x16 first intentionally so we verify sorting does NOT pick it.
        let bytes = build_synthetic_icns(&[
            (16, Rgba([255, 0, 0, 255])),
            (128, Rgba([0, 255, 0, 255])),
            (512, Rgba([0, 128, 255, 255])),
            (1024, Rgba([59, 130, 246, 255])),
        ]);

        let (inspection, decoded) = inspect_icns_bytes(&bytes, "test.icns").unwrap();
        assert_eq!(inspection.entries.len(), 4);
        assert_eq!(inspection.recommended_index, 0);
        assert_eq!(decoded[0].info.width, 1024);
        assert_eq!(decoded[0].info.height, 1024);
        assert_eq!(decoded[0].info.os_type, "ic10");
        assert!(decoded[0].info.is_recommended);
        assert!(decoded[0].info.has_alpha);
        // Verify corner pixel alpha stayed transparent.
        assert_eq!(decoded[0].image.get_pixel(0, 0)[3], 0);
        // Verify interior color preserved.
        assert_eq!(decoded[0].image.get_pixel(512, 512), &Rgba([59, 130, 246, 255]));
        // Ensure descending order.
        assert_eq!(decoded[1].info.width, 512);
        assert_eq!(decoded[2].info.width, 128);
        assert_eq!(decoded[3].info.width, 16);
    }

    #[test]
    fn rejects_invalid_icns_bytes() {
        let err = inspect_icns_bytes(b"not an icns file", "bad.icns");
        assert!(err.is_err());
    }
}
