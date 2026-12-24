use std::fs;
use std::io::Cursor;
use std::path::Path;
use std::time::Instant;

use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine};
use image::{codecs::png::PngEncoder, ColorType, ImageEncoder, ImageReader, RgbaImage};

use crate::error::AppError;
use crate::icns_reader::{inspect_icns_bytes, DecodedIcnsEntry};
use crate::ico_generator::generate_ico_bytes;
use crate::models::{
    CalibrationReport, IcnsInspectionResult, RenderPreviewResult, ResolutionPreview,
    SourceImageInfo, TransformOptions,
};
use crate::resize_engine::{auto_calibrate, render_all_resolutions, render_single_size};
use crate::svg_processor::{looks_like_svg, rasterize_svg, DEFAULT_SVG_MASTER_SIZE};

/// Loaded image session stored in Tauri managed state.
pub struct ActiveSession {
    pub source_info: SourceImageInfo,
    pub active_image: RgbaImage,
    pub icns_entries: Vec<DecodedIcnsEntry>,
    pub raw_svg_bytes: Option<Vec<u8>>,
}

/// Checks if any pixel in an `RgbaImage` has alpha < 255.
pub fn has_transparent_pixels(img: &RgbaImage) -> bool {
    img.as_raw().as_chunks::<4>().0.iter().any(|px| px[3] < 255)
}

/// Encodes an `RgbaImage` to lossless 32-bit RGBA PNG bytes.
pub fn encode_rgba_to_png_bytes(img: &RgbaImage) -> Result<Vec<u8>, AppError> {
    let mut buf = Vec::new();
    let encoder = PngEncoder::new(&mut buf);
    encoder
        .write_image(img.as_raw(), img.width(), img.height(), ColorType::Rgba8.into())
        .map_err(|err| AppError::Decode(format!("Error al codificar PNG: {err}")))?;
    Ok(buf)
}

/// Encodes an `RgbaImage` as a `data:image/png;base64,...` URL for live UI previews.
pub fn rgba_to_data_url(img: &RgbaImage) -> Result<String, AppError> {
    let bytes = encode_rgba_to_png_bytes(img)?;
    Ok(format!("data:image/png;base64,{}", BASE64_STANDARD.encode(&bytes)))
}

fn extension_lower(name_or_path: &str) -> String {
    Path::new(name_or_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default()
}

/// Detects format label from extension or magic bytes.
fn detect_format_label(ext: &str, bytes: &[u8]) -> Result<&'static str, AppError> {
    if bytes.starts_with(b"icns") || ext == "icns" {
        return Ok("ICNS");
    }
    if ext == "svg" || ext == "svgz" || looks_like_svg(bytes) || bytes.starts_with(&[0x1f, 0x8b]) {
        return Ok("SVG");
    }
    match ext {
        "png" => Ok("PNG"),
        "jpg" | "jpeg" => Ok("JPEG"),
        "webp" => Ok("WEBP"),
        "bmp" => Ok("BMP"),
        "tif" | "tiff" => Ok("TIFF"),
        "ico" => Ok("ICO"),
        "gif" => Ok("GIF"),
        _ => {
            if let Ok(guessed) = ImageReader::new(Cursor::new(bytes)).with_guessed_format() {
                if let Some(fmt) = guessed.format() {
                    return Ok(match fmt {
                        image::ImageFormat::Png => "PNG",
                        image::ImageFormat::Jpeg => "JPEG",
                        image::ImageFormat::WebP => "WEBP",
                        image::ImageFormat::Bmp => "BMP",
                        image::ImageFormat::Tiff => "TIFF",
                        image::ImageFormat::Ico => "ICO",
                        image::ImageFormat::Gif => "GIF",
                        _ => {
                            return Err(AppError::UnsupportedFormat(format!(
                                "Formato '{fmt:?}' no soportado."
                            )))
                        }
                    });
                }
            }
            Err(AppError::UnsupportedFormat(format!(
                "Extensión '.{ext}' no compatible. Usa PNG, JPG, WEBP, SVG, ICNS, BMP o TIFF."
            )))
        }
    }
}

/// Loads any supported icon/image file from disk into an `ActiveSession`.
pub fn load_from_path(path: &Path) -> Result<(ActiveSession, Option<IcnsInspectionResult>), AppError> {
    let bytes = fs::read(path)
        .map_err(|err| AppError::Io(format!("No se pudo leer '{}': {err}", path.display())))?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "imagen".to_string());
    let path_str = path.to_string_lossy().to_string();
    load_from_bytes(&file_name, &bytes, Some(path_str))
}

/// Loads any supported icon/image buffer into an `ActiveSession`.
/// For ICNS files, automatically picks the highest-resolution representation.
pub fn load_from_bytes(
    file_name: &str,
    bytes: &[u8],
    source_path: Option<String>,
) -> Result<(ActiveSession, Option<IcnsInspectionResult>), AppError> {
    if bytes.is_empty() {
        return Err(AppError::Decode("El archivo está vacío.".to_string()));
    }

    let ext = extension_lower(file_name);
    let format_label = detect_format_label(&ext, bytes)?;
    let file_size_bytes = bytes.len() as u64;

    if format_label == "ICNS" {
        let (inspection, entries) = inspect_icns_bytes(bytes, file_name)?;
        let best = &entries[inspection.recommended_index];
        let active_image = best.image.clone();
        let has_alpha = best.info.has_alpha;
        let width = active_image.width();
        let height = active_image.height();

        let source_info = SourceImageInfo {
            file_name: file_name.to_string(),
            file_path: source_path,
            format: "ICNS".to_string(),
            width,
            height,
            file_size_bytes,
            has_alpha,
            is_vector: false,
            is_icns: true,
            active_icns_index: Some(inspection.recommended_index),
        };

        return Ok((
            ActiveSession {
                source_info,
                active_image,
                icns_entries: entries,
                raw_svg_bytes: None,
            },
            Some(inspection),
        ));
    }

    if format_label == "SVG" {
        let active_image = rasterize_svg(bytes, DEFAULT_SVG_MASTER_SIZE)?;
        let has_alpha = has_transparent_pixels(&active_image);
        let source_info = SourceImageInfo {
            file_name: file_name.to_string(),
            file_path: source_path,
            format: "SVG".to_string(),
            width: active_image.width(),
            height: active_image.height(),
            file_size_bytes,
            has_alpha,
            is_vector: true,
            is_icns: false,
            active_icns_index: None,
        };

        return Ok((
            ActiveSession {
                source_info,
                active_image,
                icns_entries: Vec::new(),
                raw_svg_bytes: Some(bytes.to_vec()),
            },
            None,
        ));
    }

    let reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|err| AppError::Decode(format!("No se pudo detectar el formato: {err}")))?;
    let decoded = reader
        .decode()
        .map_err(|err| AppError::Decode(format!("No se pudo decodificar '{file_name}': {err}")))?;

    let active_image = decoded.to_rgba8();
    let has_alpha = has_transparent_pixels(&active_image);

    let source_info = SourceImageInfo {
        file_name: file_name.to_string(),
        file_path: source_path,
        format: format_label.to_string(),
        width: active_image.width(),
        height: active_image.height(),
        file_size_bytes,
        has_alpha,
        is_vector: false,
        is_icns: false,
        active_icns_index: None,
    };

    Ok((
        ActiveSession {
            source_info,
            active_image,
            icns_entries: Vec::new(),
            raw_svg_bytes: None,
        },
        None,
    ))
}

/// Switches the active ICNS entry inside an existing session.
pub fn select_icns_entry(session: &mut ActiveSession, index: usize) -> Result<SourceImageInfo, AppError> {
    if !session.source_info.is_icns {
        return Err(AppError::Validation(
            "La imagen actual no es un archivo ICNS.".to_string(),
        ));
    }
    let entry = session
        .icns_entries
        .get(index)
        .ok_or_else(|| AppError::Validation(format!("Índice ICNS fuera de rango: {index}")))?;

    session.active_image = entry.image.clone();
    session.source_info.width = entry.info.width;
    session.source_info.height = entry.info.height;
    session.source_info.has_alpha = entry.info.has_alpha;
    session.source_info.active_icns_index = Some(index);

    Ok(session.source_info.clone())
}

/// Runs the Rust auto-calibrator against the active session image.
pub fn calibrate_session(session: &ActiveSession, current: &TransformOptions) -> CalibrationReport {
    auto_calibrate(
        &session.active_image,
        session.source_info.is_vector,
        session.source_info.is_icns,
        current,
    )
}

/// Builds a live preview bundle containing a HiDPI 512px canvas preview,
/// individual PNG previews for each requested resolution, and the REAL
/// in-memory ICO byte size.
pub fn build_preview_bundle(
    session: &ActiveSession,
    options: &TransformOptions,
    resolutions: &[u32],
    encode_all_as_png: bool,
) -> Result<RenderPreviewResult, AppError> {
    let start = Instant::now();

    let frames = render_all_resolutions(&session.active_image, resolutions, options)?;
    let ico_bytes = generate_ico_bytes(&frames, encode_all_as_png)?;

    let mut resolution_previews = Vec::with_capacity(frames.len());
    let mut any_alpha = false;
    let mut included_sizes = Vec::with_capacity(frames.len());

    for (size, img) in &frames {
        let png_bytes = encode_rgba_to_png_bytes(img)?;
        let data_url = format!(
            "data:image/png;base64,{}",
            BASE64_STANDARD.encode(&png_bytes)
        );
        let has_alpha = has_transparent_pixels(img);
        if has_alpha {
            any_alpha = true;
        }
        included_sizes.push(*size);
        resolution_previews.push(ResolutionPreview {
            size: *size,
            data_url,
            png_bytes: png_bytes.len(),
            has_alpha,
        });
    }

    // Always render the main canvas at 512×512 (2× HiDPI for a 256px viewport) so
    // Windows 125%/150%/200% display scaling remains razor-sharp.
    let canvas_img = render_single_size(&session.active_image, 512, options)?;
    let canvas_url = rgba_to_data_url(&canvas_img)?;

    Ok(RenderPreviewResult {
        canvas_data_url: canvas_url,
        resolutions: resolution_previews,
        estimated_ico_bytes: ico_bytes.len(),
        has_transparency: any_alpha,
        included_sizes,
        render_time_ms: start.elapsed().as_millis() as u64,
    })
}

/// Returns a bounded preview data URL for the source image (max 512px) to keep IPC fast.
pub fn build_source_preview(img: &RgbaImage) -> Result<String, AppError> {
    let max_dim = 512u32;
    if img.width() <= max_dim && img.height() <= max_dim {
        return rgba_to_data_url(img);
    }
    let scale = max_dim as f32 / img.width().max(img.height()) as f32;
    let w = (img.width() as f32 * scale).round().max(1.0) as u32;
    let h = (img.height() as f32 * scale).round().max(1.0) as u32;
    let scaled = image::imageops::resize(img, w, h, image::imageops::FilterType::Triangle);
    rgba_to_data_url(&scaled)
}
