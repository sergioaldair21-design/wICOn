use image::{imageops::FilterType, Rgba, RgbaImage};
use rayon::prelude::*;

use crate::error::AppError;
use crate::models::{BackgroundMode, FitMode, ResizeAlgorithm, TransformOptions};

/// Maps our algorithm enum to `image::imageops::FilterType`.
pub fn to_filter_type(algorithm: ResizeAlgorithm) -> FilterType {
    match algorithm {
        ResizeAlgorithm::Lanczos => FilterType::Lanczos3,
        ResizeAlgorithm::Bicubic => FilterType::CatmullRom,
        ResizeAlgorithm::Bilinear => FilterType::Triangle,
        ResizeAlgorithm::Nearest => FilterType::Nearest,
    }
}

/// Parses `#RGB`, `#RRGGBB`, or `#RRGGBBAA` color strings.
pub fn parse_hex_color(input: &str) -> Result<Rgba<u8>, AppError> {
    let trimmed = input.trim().trim_start_matches('#');
    match trimmed.len() {
        3 => {
            let mut chars = trimmed.chars();
            let r = parse_hex_nibble(chars.next().unwrap())?;
            let g = parse_hex_nibble(chars.next().unwrap())?;
            let b = parse_hex_nibble(chars.next().unwrap())?;
            Ok(Rgba([r * 17, g * 17, b * 17, 255]))
        }
        6 => {
            let r = u8::from_str_radix(&trimmed[0..2], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            let g = u8::from_str_radix(&trimmed[2..4], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            let b = u8::from_str_radix(&trimmed[4..6], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            Ok(Rgba([r, g, b, 255]))
        }
        8 => {
            let r = u8::from_str_radix(&trimmed[0..2], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            let g = u8::from_str_radix(&trimmed[2..4], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            let b = u8::from_str_radix(&trimmed[4..6], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            let a = u8::from_str_radix(&trimmed[6..8], 16)
                .map_err(|_| AppError::Validation(format!("Color hexadecimal inválido: '{input}'")))?;
            Ok(Rgba([r, g, b, a]))
        }
        _ => Err(AppError::Validation(format!(
            "Color hexadecimal inválido: '{input}'. Usa #RRGGBB o #RRGGBBAA."
        ))),
    }
}

fn parse_hex_nibble(c: char) -> Result<u8, AppError> {
    c.to_digit(16)
        .map(|d| d as u8)
        .ok_or_else(|| AppError::Validation(format!("Dígito hexadecimal inválido: '{c}'")))
}

/// Crops away fully transparent border rows and columns around the artwork.
pub fn trim_transparent_bounds(img: &RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0u32;
    let mut max_y = 0u32;
    let mut found = false;

    for (x, y, px) in img.enumerate_pixels() {
        if px[3] > 0 {
            found = true;
            if x < min_x {
                min_x = x;
            }
            if y < min_y {
                min_y = y;
            }
            if x > max_x {
                max_x = x;
            }
            if y > max_y {
                max_y = y;
            }
        }
    }

    if !found {
        return img.clone();
    }

    let crop_w = max_x - min_x + 1;
    let crop_h = max_y - min_y + 1;
    if crop_w == w && crop_h == h {
        return img.clone();
    }

    image::imageops::crop_imm(img, min_x, min_y, crop_w, crop_h).to_image()
}

/// Resizes an RGBA image using premultiplied alpha for interpolated filters so
/// semi-transparent edges do not acquire dark fringes/halos.
pub fn resize_rgba_premultiplied(
    src: &RgbaImage,
    target_w: u32,
    target_h: u32,
    algorithm: ResizeAlgorithm,
) -> RgbaImage {
    let tw = target_w.max(1);
    let th = target_h.max(1);

    if src.width() == tw && src.height() == th {
        return src.clone();
    }

    if algorithm == ResizeAlgorithm::Nearest {
        return image::imageops::resize(src, tw, th, FilterType::Nearest);
    }

    let mut premul = RgbaImage::new(src.width(), src.height());
    for (dst, sp) in premul.pixels_mut().zip(src.pixels()) {
        let a = sp[3] as f32 / 255.0;
        *dst = Rgba([
            (sp[0] as f32 * a).round().clamp(0.0, 255.0) as u8,
            (sp[1] as f32 * a).round().clamp(0.0, 255.0) as u8,
            (sp[2] as f32 * a).round().clamp(0.0, 255.0) as u8,
            sp[3],
        ]);
    }

    let mut resized = image::imageops::resize(&premul, tw, th, to_filter_type(algorithm));

    for px in resized.pixels_mut() {
        let a = px[3];
        if a == 0 {
            *px = Rgba([0, 0, 0, 0]);
        } else if a < 255 {
            let af = a as f32 / 255.0;
            px[0] = (px[0] as f32 / af).round().clamp(0.0, 255.0) as u8;
            px[1] = (px[1] as f32 / af).round().clamp(0.0, 255.0) as u8;
            px[2] = (px[2] as f32 / af).round().clamp(0.0, 255.0) as u8;
        }
    }

    resized
}

/// Porter-Duff `source-over` alpha blend of `src` onto `dst`.
#[inline]
fn blend_over(dst: Rgba<u8>, src: Rgba<u8>) -> Rgba<u8> {
    let sa = src[3] as f32 / 255.0;
    if sa <= 0.0 {
        return dst;
    }
    if sa >= 1.0 {
        return src;
    }
    let da = dst[3] as f32 / 255.0;
    let out_a = sa + da * (1.0 - sa);
    if out_a <= 0.0 {
        return Rgba([0, 0, 0, 0]);
    }
    let inv_sa = 1.0 - sa;
    let r = (src[0] as f32 * sa + dst[0] as f32 * da * inv_sa) / out_a;
    let g = (src[1] as f32 * sa + dst[1] as f32 * da * inv_sa) / out_a;
    let b = (src[2] as f32 * sa + dst[2] as f32 * da * inv_sa) / out_a;
    Rgba([
        r.round().clamp(0.0, 255.0) as u8,
        g.round().clamp(0.0, 255.0) as u8,
        b.round().clamp(0.0, 255.0) as u8,
        (out_a * 255.0).round().clamp(0.0, 255.0) as u8,
    ])
}

/// Applies anti-aliased rounded corners (signed distance field) to a square image.
fn apply_rounded_corners(img: &mut RgbaImage, corner_radius_pct: f32) {
    let pct = corner_radius_pct.clamp(0.0, 50.0);
    if pct <= 0.0 {
        return;
    }
    let w = img.width() as f32;
    let h = img.height() as f32;
    let half_w = w * 0.5;
    let half_h = h * 0.5;
    let r = half_w.min(half_h) * (pct / 50.0);
    let inner_w = half_w - r;
    let inner_h = half_h - r;

    for (x, y, px) in img.enumerate_pixels_mut() {
        let cx = (x as f32 + 0.5) - half_w;
        let cy = (y as f32 + 0.5) - half_h;
        let dx = cx.abs() - inner_w;
        let dy = cy.abs() - inner_h;
        let dist = dx.max(0.0).hypot(dy.max(0.0)) + dx.max(dy).min(0.0) - r;
        // 1px smooth anti-aliased transition at boundary.
        let coverage = (0.5 - dist).clamp(0.0, 1.0);
        if coverage < 1.0 {
            px[3] = (px[3] as f32 * coverage).round().clamp(0.0, 255.0) as u8;
            if px[3] == 0 {
                *px = Rgba([0, 0, 0, 0]);
            }
        }
    }
}

/// Renders a single square `target_size x target_size` icon directly from the
/// original master `source` image using the requested resize/fit/canvas options.
pub fn render_single_size(
    source: &RgbaImage,
    target_size: u32,
    options: &TransformOptions,
) -> Result<RgbaImage, AppError> {
    if target_size == 0 || target_size > 1024 {
        return Err(AppError::Resize(format!(
            "Tamaño de salida fuera de rango: {target_size}px (esperado 1..=1024)."
        )));
    }
    if source.width() == 0 || source.height() == 0 {
        return Err(AppError::Resize("La imagen fuente tiene dimensiones nulas.".to_string()));
    }

    let working = if options.trim_transparent || options.fit_mode == FitMode::Auto {
        trim_transparent_bounds(source)
    } else {
        source.clone()
    };

    let src_w = working.width() as f32;
    let src_h = working.height() as f32;
    let canvas_f = target_size as f32;

    let scale_factor = options.scale.clamp(0.1, 3.0) * options.zoom.clamp(0.25, 4.0);
    // Leave subtle breathing margin in Auto mode when artwork touches edges.
    let auto_margin = if options.fit_mode == FitMode::Auto {
        0.92
    } else {
        1.0
    };

    let (draw_w_f, draw_h_f) = if !options.maintain_aspect_ratio || options.fit_mode == FitMode::Stretch {
        (
            canvas_f * scale_factor * auto_margin,
            canvas_f * scale_factor * auto_margin,
        )
    } else {
        let base_scale = match options.fit_mode {
            FitMode::Cover => (canvas_f / src_w).max(canvas_f / src_h),
            FitMode::Auto | FitMode::Contain => (canvas_f / src_w).min(canvas_f / src_h),
            FitMode::Stretch => unreachable!(),
        };
        let eff_scale = base_scale * scale_factor * auto_margin;
        (src_w * eff_scale, src_h * eff_scale)
    };

    let draw_w = draw_w_f.round().clamp(1.0, (target_size * 8) as f32) as u32;
    let draw_h = draw_h_f.round().clamp(1.0, (target_size * 8) as f32) as u32;

    let resized = resize_rgba_premultiplied(&working, draw_w, draw_h, options.algorithm);

    let bg_pixel = match options.background_mode {
        BackgroundMode::Transparent => Rgba([0, 0, 0, 0]),
        BackgroundMode::SolidColor => parse_hex_color(&options.background_color)?,
    };

    let mut canvas = RgbaImage::from_pixel(target_size, target_size, bg_pixel);

    let offset_x_px = (options.offset_x.clamp(-100.0, 100.0) / 100.0) * canvas_f;
    let offset_y_px = (options.offset_y.clamp(-100.0, 100.0) / 100.0) * canvas_f;

    let pos_x = ((canvas_f - draw_w as f32) * 0.5 + offset_x_px).round() as i32;
    let pos_y = ((canvas_f - draw_h as f32) * 0.5 + offset_y_px).round() as i32;

    let dst_size_i = target_size as i32;
    let src_w_i = draw_w as i32;
    let src_h_i = draw_h as i32;

    let x_start = pos_x.max(0);
    let y_start = pos_y.max(0);
    let x_end = (pos_x + src_w_i).min(dst_size_i);
    let y_end = (pos_y + src_h_i).min(dst_size_i);

    for dy in y_start..y_end {
        let sy = (dy - pos_y) as u32;
        for dx in x_start..x_end {
            let sx = (dx - pos_x) as u32;
            let src_px = *resized.get_pixel(sx, sy);
            let dst_px = *canvas.get_pixel(dx as u32, dy as u32);
            canvas.put_pixel(dx as u32, dy as u32, blend_over(dst_px, src_px));
        }
    }

    if options.corner_radius > 0.0 {
        apply_rounded_corners(&mut canvas, options.corner_radius);
    }

    Ok(canvas)
}

/// Generates every requested icon resolution independently from the original
/// master image in parallel using Rayon.
pub fn render_all_resolutions(
    source: &RgbaImage,
    resolutions: &[u32],
    options: &TransformOptions,
) -> Result<Vec<(u32, RgbaImage)>, AppError> {
    if resolutions.is_empty() {
        return Err(AppError::Validation(
            "Debes seleccionar al menos una resolución.".to_string(),
        ));
    }

    let mut unique: Vec<u32> = resolutions.to_vec();
    unique.sort_unstable();
    unique.dedup();

    // Trim once up front when enabled so parallel workers avoid duplicating work.
    let trimmed_once = if options.trim_transparent || options.fit_mode == FitMode::Auto {
        Some(trim_transparent_bounds(source))
    } else {
        None
    };
    let effective_source = trimmed_once.as_ref().unwrap_or(source);
    let mut worker_opts = options.clone();
    worker_opts.trim_transparent = false;
    if worker_opts.fit_mode == FitMode::Auto {
        // Keep Auto's 92% breathing room without re-scanning bounds.
        let mut results: Vec<(u32, RgbaImage)> = unique
            .par_iter()
            .map(|&size| render_single_size(effective_source, size, options).map(|img| (size, img)))
            .collect::<Result<Vec<_>, AppError>>()?;
        results.sort_by_key(|(size, _)| *size);
        return Ok(results);
    }

    let mut results: Vec<(u32, RgbaImage)> = unique
        .par_iter()
        .map(|&size| render_single_size(effective_source, size, &worker_opts).map(|img| (size, img)))
        .collect::<Result<Vec<_>, AppError>>()?;
    results.sort_by_key(|(size, _)| *size);
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::STANDARD_RESOLUTIONS;

    fn sample_rect_with_alpha() -> RgbaImage {
        let mut img = RgbaImage::from_pixel(200, 100, Rgba([0, 0, 0, 0]));
        for y in 20..80 {
            for x in 40..160 {
                img.put_pixel(x, y, Rgba([59, 130, 246, 255]));
            }
        }
        img
    }

    #[test]
    fn renders_all_algorithms_and_resolutions() {
        let src = sample_rect_with_alpha();
        for alg in [
            ResizeAlgorithm::Lanczos,
            ResizeAlgorithm::Bicubic,
            ResizeAlgorithm::Bilinear,
            ResizeAlgorithm::Nearest,
        ] {
            let opts = TransformOptions {
                algorithm: alg,
                ..Default::default()
            };
            let frames = render_all_resolutions(&src, &STANDARD_RESOLUTIONS, &opts).unwrap();
            assert_eq!(frames.len(), 7);
            for (expected, (actual, img)) in STANDARD_RESOLUTIONS.iter().zip(frames.iter()) {
                assert_eq!(expected, actual);
                assert_eq!(img.dimensions(), (*expected, *expected));
            }
        }
    }

    #[test]
    fn preserves_transparent_and_solid_backgrounds() {
        let src = sample_rect_with_alpha();
        let transparent_opts = TransformOptions {
            background_mode: BackgroundMode::Transparent,
            ..Default::default()
        };
        let t_img = render_single_size(&src, 64, &transparent_opts).unwrap();
        assert_eq!(t_img.get_pixel(0, 0)[3], 0);

        let solid_opts = TransformOptions {
            background_mode: BackgroundMode::SolidColor,
            background_color: "#1E293B".to_string(),
            ..Default::default()
        };
        let s_img = render_single_size(&src, 64, &solid_opts).unwrap();
        assert_eq!(s_img.get_pixel(0, 0), &Rgba([0x1E, 0x29, 0x3B, 255]));
    }

    #[test]
    fn premultiplied_resize_avoids_dark_halos() {
        let mut src = RgbaImage::from_pixel(64, 64, Rgba([0, 0, 0, 0]));
        for y in 0..64 {
            for x in 0..32 {
                src.put_pixel(x, y, Rgba([255, 255, 255, 255]));
            }
        }
        let out = resize_rgba_premultiplied(&src, 32, 32, ResizeAlgorithm::Bilinear);
        // Any semi-transparent boundary pixel must retain pure white RGB (255,255,255), not gray/black.
        let mut saw_semi = false;
        for px in out.pixels() {
            if px[3] > 10 && px[3] < 245 {
                saw_semi = true;
                assert!(
                    px[0] >= 250 && px[1] >= 250 && px[2] >= 250,
                    "Expected pure white RGB on semi-transparent edge, got {px:?}"
                );
            }
        }
        assert!(saw_semi, "Expected anti-aliased edge pixels in resized output");
    }

    #[test]
    fn handles_offsets_zoom_and_rounded_corners_safely() {
        let src = sample_rect_with_alpha();
        let opts = TransformOptions {
            fit_mode: FitMode::Cover,
            zoom: 2.0,
            scale: 1.5,
            offset_x: 100.0,
            offset_y: -100.0,
            corner_radius: 25.0,
            ..Default::default()
        };
        let img = render_single_size(&src, 128, &opts).unwrap();
        assert_eq!(img.dimensions(), (128, 128));
        assert_eq!(img.get_pixel(0, 0)[3], 0);
    }

    #[test]
    fn auto_fit_trims_transparent_margins() {
        let src = sample_rect_with_alpha();
        let auto_opts = TransformOptions {
            fit_mode: FitMode::Auto,
            ..Default::default()
        };
        let img = render_single_size(&src, 64, &auto_opts).unwrap();
        // Center must be filled with artwork color.
        assert_eq!(img.get_pixel(32, 32)[3], 255);
        // Corner stays transparent.
        assert_eq!(img.get_pixel(0, 0)[3], 0);
    }
}
