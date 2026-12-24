use std::sync::OnceLock;

use image::{Rgba, RgbaImage};
use resvg::{tiny_skia, usvg};

use crate::error::AppError;

/// Default high-resolution rasterization target for SVG sources so all ICO
/// layers downscale cleanly from sharp vector artwork.
pub const DEFAULT_SVG_MASTER_SIZE: u32 = 1024;
const MAX_SVG_DIMENSION: u32 = 4096;

static FONT_RESOLVER: OnceLock<usvg::FontdbResolver> = OnceLock::new();

fn font_resolver() -> &'static usvg::FontdbResolver {
    FONT_RESOLVER.get_or_init(usvg::FontdbResolver::system)
}

/// Parses raw SVG (or SVGZ) bytes into a `usvg::Tree`.
pub fn load_svg_tree(bytes: &[u8]) -> Result<usvg::Tree, AppError> {
    if bytes.is_empty() {
        return Err(AppError::Svg("El archivo SVG está vacío.".to_string()));
    }
    let options = usvg::Options::default();
    let resolvers = usvg::Resolvers {
        font: font_resolver(),
        ..usvg::Resolvers::default()
    };
    usvg::Tree::from_data(bytes, &options, &resolvers)
        .map_err(|err| AppError::Svg(err.to_string()))
}

/// Returns the intrinsic SVG viewport dimensions rounded to positive pixels.
pub fn inspect_svg_dimensions(bytes: &[u8]) -> Result<(u32, u32), AppError> {
    let tree = load_svg_tree(bytes)?;
    let size = tree.size();
    let width = size.width().round().max(1.0) as u32;
    let height = size.height().round().max(1.0) as u32;
    Ok((width, height))
}

/// Rasterizes an SVG preserving its aspect ratio so the longest side matches
/// `max_side` (clamped to `1..=4096`). Converts `tiny_skia`'s premultiplied
/// RGBA buffer into straight alpha `RgbaImage`.
pub fn rasterize_svg(bytes: &[u8], max_side: u32) -> Result<RgbaImage, AppError> {
    let tree = load_svg_tree(bytes)?;
    let src_size = tree.size();
    let src_w = src_size.width();
    let src_h = src_size.height();

    if src_w <= 0.0 || src_h <= 0.0 || !src_w.is_finite() || !src_h.is_finite() {
        return Err(AppError::Svg(
            "El SVG no contiene dimensiones válidas.".to_string(),
        ));
    }

    let clamped_max = max_side.clamp(1, MAX_SVG_DIMENSION) as f32;
    let scale = clamped_max / src_w.max(src_h);
    let target_w = (src_w * scale).round().clamp(1.0, MAX_SVG_DIMENSION as f32) as u32;
    let target_h = (src_h * scale).round().clamp(1.0, MAX_SVG_DIMENSION as f32) as u32;

    let mut pixmap = tiny_skia::Pixmap::new(target_w, target_h).ok_or_else(|| {
        AppError::Svg(format!(
            "No se pudo asignar el búfer de renderizado SVG ({target_w}x{target_h})."
        ))
    })?;

    let scale_x = target_w as f32 / src_w;
    let scale_y = target_h as f32 / src_h;
    let transform = tiny_skia::Transform::from_scale(scale_x, scale_y);

    resvg::render(&tree, transform, &mut pixmap.as_mut());

    // Demultiply tiny_skia's premultiplied RGBA pixels into straight RGBA.
    let mut out = RgbaImage::new(target_w, target_h);
    for (dst, src) in out.pixels_mut().zip(pixmap.pixels()) {
        let color = src.demultiply();
        *dst = Rgba([color.red(), color.green(), color.blue(), color.alpha()]);
    }

    Ok(out)
}

/// Checks whether bytes look like an SVG/SVGZ document.
pub fn looks_like_svg(bytes: &[u8]) -> bool {
    if bytes.starts_with(&[0x1f, 0x8b]) {
        return false;
    }
    let head_len = bytes.len().min(1024);
    if let Ok(head) = std::str::from_utf8(&bytes[..head_len]) {
        let lower = head.trim_start().to_ascii_lowercase();
        return lower.starts_with("<svg")
            || (lower.starts_with("<?xml") && lower.contains("<svg"))
            || lower.contains("<svg ");
    }
    false
}
