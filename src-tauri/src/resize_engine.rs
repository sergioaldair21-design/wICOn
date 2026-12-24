use std::collections::HashSet;
use std::f32::consts::PI;
use std::sync::OnceLock;

use image::{imageops::FilterType, Rgba, RgbaImage};
use rayon::prelude::*;

use crate::error::AppError;
use crate::models::{
    BackgroundMode, CalibrationReport, FitMode, ResizeAlgorithm, TransformOptions,
};

static SRGB_TO_LINEAR_LUT: OnceLock<[f32; 256]> = OnceLock::new();

#[inline]
fn srgb_u8_to_linear(value: u8) -> f32 {
    let lut = SRGB_TO_LINEAR_LUT.get_or_init(|| {
        let mut table = [0.0f32; 256];
        for (i, slot) in table.iter_mut().enumerate() {
            let s = i as f32 / 255.0;
            *slot = if s <= 0.04045 {
                s / 12.92
            } else {
                ((s + 0.055) / 1.055).powf(2.4)
            };
        }
        table
    });
    lut[value as usize]
}

#[inline]
fn linear_to_srgb_u8(value: f32) -> u8 {
    let c = value.clamp(0.0, 1.0);
    let s = if c <= 0.0031308 {
        c * 12.92
    } else {
        1.055 * c.powf(1.0 / 2.4) - 0.055
    };
    (s * 255.0).round().clamp(0.0, 255.0) as u8
}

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

/// Computes the optical bounding box `(min_x, min_y, max_x, max_y)` of pixels
/// whose alpha is `>= threshold.max(1)`.
fn find_opaque_bounds(img: &RgbaImage, alpha_threshold: u8) -> Option<(u32, u32, u32, u32)> {
    let (w, h) = img.dimensions();
    let threshold = alpha_threshold.max(1);
    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0u32;
    let mut max_y = 0u32;
    let mut found = false;

    for (x, y, px) in img.enumerate_pixels() {
        if px[3] >= threshold {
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

    if found {
        Some((min_x, min_y, max_x, max_y))
    } else {
        None
    }
}

/// Crops away transparent border margins (and faint macOS shadow tails when
/// `alpha_threshold > 1`), leaving a tiny 2% optical safety margin when
/// `alpha_threshold > 1` so anti-aliased edges are never clipped abruptly.
pub fn trim_transparent_bounds_with_threshold(img: &RgbaImage, alpha_threshold: u8) -> RgbaImage {
    let (w, h) = img.dimensions();
    let threshold = alpha_threshold.max(1);
    let Some((mut min_x, mut min_y, mut max_x, mut max_y)) = find_opaque_bounds(img, threshold) else {
        return img.clone();
    };

    if threshold > 1 {
        let base_w = max_x - min_x + 1;
        let base_h = max_y - min_y + 1;
        let pad = ((base_w.max(base_h) as f32) * 0.02).round() as u32;
        if pad > 0 {
            min_x = min_x.saturating_sub(pad);
            min_y = min_y.saturating_sub(pad);
            max_x = (max_x + pad).min(w - 1);
            max_y = (max_y + pad).min(h - 1);
        }
    }

    let crop_w = max_x - min_x + 1;
    let crop_h = max_y - min_y + 1;
    if crop_w == w && crop_h == h {
        return img.clone();
    }

    image::imageops::crop_imm(img, min_x, min_y, crop_w, crop_h).to_image()
}

/// Crops away fully transparent border rows and columns around the artwork.
pub fn trim_transparent_bounds(img: &RgbaImage) -> RgbaImage {
    trim_transparent_bounds_with_threshold(img, 1)
}

#[inline]
fn sinc(x: f32) -> f32 {
    if x.abs() < 1e-6 {
        1.0
    } else {
        let px = PI * x;
        px.sin() / px
    }
}

#[inline]
fn eval_kernel(algorithm: ResizeAlgorithm, x: f32) -> f32 {
    let ax = x.abs();
    match algorithm {
        ResizeAlgorithm::Lanczos => {
            if ax >= 3.0 {
                0.0
            } else {
                sinc(ax) * sinc(ax / 3.0)
            }
        }
        ResizeAlgorithm::Bicubic => {
            // Catmull-Rom cubic spline (radius 2).
            if ax < 1.0 {
                1.5 * ax * ax * ax - 2.5 * ax * ax + 1.0
            } else if ax < 2.0 {
                -0.5 * ax * ax * ax + 2.5 * ax * ax - 4.0 * ax + 2.0
            } else {
                0.0
            }
        }
        ResizeAlgorithm::Bilinear => {
            if ax < 1.0 {
                1.0 - ax
            } else {
                0.0
            }
        }
        ResizeAlgorithm::Nearest => {
            if ax < 0.5 {
                1.0
            } else {
                0.0
            }
        }
    }
}

fn kernel_radius(algorithm: ResizeAlgorithm) -> f32 {
    match algorithm {
        ResizeAlgorithm::Lanczos => 3.0,
        ResizeAlgorithm::Bicubic => 2.0,
        ResizeAlgorithm::Bilinear => 1.0,
        ResizeAlgorithm::Nearest => 0.5,
    }
}

struct FilterWeights {
    start: usize,
    weights: Vec<f32>,
}

fn build_filter_weights(src_len: usize, dst_len: usize, algorithm: ResizeAlgorithm) -> Vec<FilterWeights> {
    let scale = src_len as f32 / dst_len as f32;
    let filter_scale = scale.max(1.0);
    let support = kernel_radius(algorithm) * filter_scale;

    let mut table = Vec::with_capacity(dst_len);
    for i in 0..dst_len {
        let center = (i as f32 + 0.5) * scale - 0.5;
        let left = (center - support).floor().max(0.0) as usize;
        let right = ((center + support).ceil().min((src_len - 1) as f32)) as usize;

        let mut weights = Vec::with_capacity(right.saturating_sub(left) + 1);
        let mut sum = 0.0f32;
        for src_idx in left..=right {
            let d = (src_idx as f32 - center) / filter_scale;
            let w = eval_kernel(algorithm, d);
            weights.push(w);
            sum += w;
        }
        if sum.abs() > 1e-8 {
            let inv = 1.0 / sum;
            for w in &mut weights {
                *w *= inv;
            }
        } else if !weights.is_empty() {
            let mid = weights.len() / 2;
            weights[mid] = 1.0;
        }

        table.push(FilterWeights {
            start: left,
            weights,
        });
    }
    table
}

/// Halves a linear premultiplied RGBA buffer using exact area-weighted 2×2
/// box downsampling (handles odd dimensions cleanly without shifting center).
fn box_halve_linear(buf: &[[f32; 4]], src_w: usize, src_h: usize) -> (Vec<[f32; 4]>, usize, usize) {
    let dst_w = src_w.div_ceil(2);
    let dst_h = src_h.div_ceil(2);
    let mut out = vec![[0.0f32; 4]; dst_w * dst_h];

    for dy in 0..dst_h {
        let sy0 = dy * 2;
        let sy1 = sy0 + 1;
        let has_y1 = sy1 < src_h;
        let row0 = sy0 * src_w;
        let row1 = if has_y1 { sy1 * src_w } else { 0 };

        for dx in 0..dst_w {
            let sx0 = dx * 2;
            let sx1 = sx0 + 1;
            let has_x1 = sx1 < src_w;

            let mut acc = buf[row0 + sx0];
            let mut count = 1.0f32;

            if has_x1 {
                let p = buf[row0 + sx1];
                acc[0] += p[0];
                acc[1] += p[1];
                acc[2] += p[2];
                acc[3] += p[3];
                count += 1.0;
            }
            if has_y1 {
                let p = buf[row1 + sx0];
                acc[0] += p[0];
                acc[1] += p[1];
                acc[2] += p[2];
                acc[3] += p[3];
                count += 1.0;
                if has_x1 {
                    let p2 = buf[row1 + sx1];
                    acc[0] += p2[0];
                    acc[1] += p2[1];
                    acc[2] += p2[2];
                    acc[3] += p2[3];
                    count += 1.0;
                }
            }

            let inv = 1.0 / count;
            out[dy * dst_w + dx] = [acc[0] * inv, acc[1] * inv, acc[2] * inv, acc[3] * inv];
        }
    }

    (out, dst_w, dst_h)
}

/// Resizes an RGBA image using progressive 2×2 halving followed by separable
/// `f32` premultiplied linear-light resampling (`sRGB -> linear -> sRGB`).
/// Eliminates both gamma darkening on edges and wide-kernel ringing on extreme
/// reductions (e.g., `1024×1024 -> 16×16`).
pub fn resize_rgba_linear_progressive(
    src: &RgbaImage,
    target_w: u32,
    target_h: u32,
    algorithm: ResizeAlgorithm,
) -> RgbaImage {
    let tw = target_w.max(1) as usize;
    let th = target_h.max(1) as usize;
    let sw = src.width() as usize;
    let sh = src.height() as usize;

    if sw == tw && sh == th {
        return src.clone();
    }

    if algorithm == ResizeAlgorithm::Nearest {
        return image::imageops::resize(src, tw as u32, th as u32, FilterType::Nearest);
    }

    // Convert sRGB u8 to premultiplied linear-light f32.
    let mut cur: Vec<[f32; 4]> = src
        .pixels()
        .map(|sp| {
            let a = sp[3] as f32 / 255.0;
            [
                srgb_u8_to_linear(sp[0]) * a,
                srgb_u8_to_linear(sp[1]) * a,
                srgb_u8_to_linear(sp[2]) * a,
                a,
            ]
        })
        .collect();
    let mut cur_w = sw;
    let mut cur_h = sh;

    // Progressive 2×2 linear-light box halving while > 4× target so Lanczos/Bicubic
    // retains crisp high-frequency strokes on 48–96px icons without pre-blurring.
    while cur_w > tw * 4 && cur_h > th * 4 {
        let (next, nw, nh) = box_halve_linear(&cur, cur_w, cur_h);
        cur = next;
        cur_w = nw;
        cur_h = nh;
    }

    // Separable horizontal pass.
    let h_buf = if cur_w != tw {
        let weights = build_filter_weights(cur_w, tw, algorithm);
        let mut out = vec![[0.0f32; 4]; tw * cur_h];
        for y in 0..cur_h {
            let src_row = y * cur_w;
            let dst_row = y * tw;
            for (dx, fw) in weights.iter().enumerate() {
                let mut r = 0.0f32;
                let mut g = 0.0f32;
                let mut b = 0.0f32;
                let mut a = 0.0f32;
                for (k, &w) in fw.weights.iter().enumerate() {
                    let p = cur[src_row + fw.start + k];
                    r += p[0] * w;
                    g += p[1] * w;
                    b += p[2] * w;
                    a += p[3] * w;
                }
                // Clamp alpha first and clamp negative ringing lobes in RGB.
                let ac = a.clamp(0.0, 1.0);
                out[dst_row + dx] = [r.clamp(0.0, 1.0), g.clamp(0.0, 1.0), b.clamp(0.0, 1.0), ac];
            }
        }
        out
    } else {
        cur
    };

    // Separable vertical pass.
    let v_buf = if cur_h != th {
        let weights = build_filter_weights(cur_h, th, algorithm);
        let mut out = vec![[0.0f32; 4]; tw * th];
        for (dy, fw) in weights.iter().enumerate() {
            let dst_row = dy * tw;
            for x in 0..tw {
                let mut r = 0.0f32;
                let mut g = 0.0f32;
                let mut b = 0.0f32;
                let mut a = 0.0f32;
                for (k, &w) in fw.weights.iter().enumerate() {
                    let p = h_buf[(fw.start + k) * tw + x];
                    r += p[0] * w;
                    g += p[1] * w;
                    b += p[2] * w;
                    a += p[3] * w;
                }
                let ac = a.clamp(0.0, 1.0);
                out[dst_row + x] = [r.clamp(0.0, 1.0), g.clamp(0.0, 1.0), b.clamp(0.0, 1.0), ac];
            }
        }
        out
    } else {
        h_buf
    };

    // Un-premultiply safely and encode linear f32 back to sRGB u8.
    let mut final_img = RgbaImage::new(tw as u32, th as u32);
    for (dst, p) in final_img.pixels_mut().zip(v_buf.iter()) {
        let a = p[3].clamp(0.0, 1.0);
        if a <= 1e-4 {
            *dst = Rgba([0, 0, 0, 0]);
        } else {
            let inv_a = 1.0 / a;
            *dst = Rgba([
                linear_to_srgb_u8(p[0] * inv_a),
                linear_to_srgb_u8(p[1] * inv_a),
                linear_to_srgb_u8(p[2] * inv_a),
                (a * 255.0).round().clamp(0.0, 255.0) as u8,
            ]);
        }
    }

    final_img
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

/// Alpha-aware luminance-only Unsharp Mask tuned for crisp Windows icons.
/// Transparent neighbor pixels receive zero weight so edges never develop halos.
pub fn apply_adaptive_unsharp_mask(
    canvas: &mut RgbaImage,
    target_size: u32,
    sharpen: f32,
    adaptive: bool,
    algorithm: ResizeAlgorithm,
) {
    let clamped = sharpen.clamp(0.0, 1.0);
    if clamped <= 0.001 || algorithm == ResizeAlgorithm::Nearest {
        return;
    }

    let w = canvas.width() as usize;
    let h = canvas.height() as usize;
    if w < 3 || h < 3 {
        return;
    }

    let (radius, sigma): (isize, f32) = if target_size <= 24 {
        (1, 0.55)
    } else if target_size <= 48 {
        (1, 0.65)
    } else if target_size <= 96 {
        (1, 0.72)
    } else if target_size <= 128 {
        (2, 0.80)
    } else {
        (2, 1.00)
    };

    let mut kernel = Vec::with_capacity((radius * 2 + 1) as usize);
    let denom = 2.0 * sigma * sigma;
    for k in -radius..=radius {
        kernel.push((-(k * k) as f32 / denom).exp());
    }

    let raw = canvas.as_raw();
    let mut lum = vec![0.0f32; w * h];
    let mut alpha = vec![0.0f32; w * h];
    for i in 0..(w * h) {
        let base = i * 4;
        let r = raw[base] as f32 / 255.0;
        let g = raw[base + 1] as f32 / 255.0;
        let b = raw[base + 2] as f32 / 255.0;
        lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        alpha[i] = raw[base + 3] as f32 / 255.0;
    }

    // Separable alpha-weighted Gaussian blur (horizontal then vertical).
    let mut blur_h = vec![0.0f32; w * h];
    let mut alpha_h = vec![0.0f32; w * h];
    for y in 0..h {
        let row = y * w;
        for x in 0..w {
            let mut sum_ya = 0.0f32;
            let mut sum_a = 0.0f32;
            for (ki, &kw) in kernel.iter().enumerate() {
                let nx = (x as isize + ki as isize - radius).clamp(0, w as isize - 1) as usize;
                let idx = row + nx;
                let wa = kw * alpha[idx];
                sum_ya += lum[idx] * wa;
                sum_a += wa;
            }
            let out_idx = row + x;
            alpha_h[out_idx] = sum_a;
            blur_h[out_idx] = if sum_a > 1e-4 { sum_ya / sum_a } else { lum[out_idx] };
        }
    }

    let mut blur_v = vec![0.0f32; w * h];
    for y in 0..h {
        for x in 0..w {
            let mut sum_ya = 0.0f32;
            let mut sum_a = 0.0f32;
            for (ki, &kw) in kernel.iter().enumerate() {
                let ny = (y as isize + ki as isize - radius).clamp(0, h as isize - 1) as usize;
                let idx = ny * w + x;
                let wa = kw * alpha_h[idx];
                sum_ya += blur_h[idx] * wa;
                sum_a += wa;
            }
            let out_idx = y * w + x;
            blur_v[out_idx] = if sum_a > 1e-4 { sum_ya / sum_a } else { lum[out_idx] };
        }
    }

    let size_mult = if adaptive {
        if target_size <= 24 {
            1.35
        } else if target_size <= 48 {
            1.15
        } else if target_size <= 96 {
            1.00
        } else if target_size <= 128 {
            0.85
        } else {
            0.65
        }
    } else {
        1.0
    };
    let gain = clamped * 1.45 * size_mult;
    let threshold = 0.012f32;

    for (i, px) in canvas.pixels_mut().enumerate() {
        if px[3] <= 8 {
            continue;
        }
        let delta = lum[i] - blur_v[i];
        if delta.abs() <= threshold {
            continue;
        }
        let boost = (delta * gain).clamp(-0.22, 0.22);
        let boost_u8 = boost * 255.0;
        px[0] = (px[0] as f32 + boost_u8).round().clamp(0.0, 255.0) as u8;
        px[1] = (px[1] as f32 + boost_u8).round().clamp(0.0, 255.0) as u8;
        px[2] = (px[2] as f32 + boost_u8).round().clamp(0.0, 255.0) as u8;
    }
}

/// Applies gentle smoothstep contrast to semi-transparent silhouette pixels on
/// small icon sizes (`<= 64px`) so edges stay firm without jagged aliasing.
pub fn apply_edge_alpha_crispness(
    canvas: &mut RgbaImage,
    target_size: u32,
    edge_crispness: f32,
    algorithm: ResizeAlgorithm,
) {
    let clamped = edge_crispness.clamp(0.0, 1.0);
    if clamped <= 0.001 || target_size > 96 || algorithm == ResizeAlgorithm::Nearest {
        return;
    }

    let size_weight = if target_size <= 24 {
        1.0
    } else if target_size <= 32 {
        0.80
    } else if target_size <= 48 {
        0.55
    } else if target_size <= 64 {
        0.30
    } else {
        0.18
    };
    let amount = (clamped * size_weight * 0.65).clamp(0.0, 0.65);

    for px in canvas.pixels_mut() {
        let a_u8 = px[3];
        if a_u8 == 0 || a_u8 == 255 {
            continue;
        }
        let a = a_u8 as f32 / 255.0;
        let smooth = a * a * (3.0 - 2.0 * a);
        let blended = a + (smooth - a) * amount;
        let next_a = (blended * 255.0).round().clamp(0.0, 255.0) as u8;
        px[3] = next_a;
        if next_a == 0 {
            *px = Rgba([0, 0, 0, 0]);
        }
    }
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
/// original master `source` image using the requested resize/fit/sharpness options.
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
        return Err(AppError::Resize(
            "La imagen fuente tiene dimensiones nulas.".to_string(),
        ));
    }

    let working = if options.trim_transparent || options.fit_mode == FitMode::Auto {
        trim_transparent_bounds_with_threshold(source, options.trim_alpha_threshold)
    } else {
        source.clone()
    };

    render_from_prepared(&working, target_size, options)
}

fn render_from_prepared(
    working: &RgbaImage,
    target_size: u32,
    options: &TransformOptions,
) -> Result<RgbaImage, AppError> {
    let src_w = working.width() as f32;
    let src_h = working.height() as f32;
    let canvas_f = target_size as f32;

    let scale_factor = options.scale.clamp(0.1, 3.0) * options.zoom.clamp(0.25, 4.0);
    // Keep 100% of tiny 16–24px icons sharp; leave gentle breathing room on larger Auto renders.
    let auto_margin = if options.fit_mode == FitMode::Auto {
        if target_size <= 24 {
            1.0
        } else if target_size <= 48 {
            0.94
        } else {
            0.92
        }
    } else {
        1.0
    };

    let (draw_w_f, draw_h_f) =
        if !options.maintain_aspect_ratio || options.fit_mode == FitMode::Stretch {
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

    let mut draw_w = draw_w_f.round().clamp(1.0, (target_size * 8) as f32) as u32;
    let mut draw_h = draw_h_f.round().clamp(1.0, (target_size * 8) as f32) as u32;

    // Even-parity snapping keeps centered small square icons aligned to whole pixels.
    if target_size <= 96
        && options.offset_x.abs() < 0.01
        && options.offset_y.abs() < 0.01
        && draw_w == draw_h
        && draw_w < target_size
        && !(target_size - draw_w).is_multiple_of(2)
    {
        let snapped = (draw_w + 1).min(target_size);
        draw_w = snapped;
        draw_h = snapped;
    }

    let resized = if options.linear_light && options.algorithm != ResizeAlgorithm::Nearest {
        resize_rgba_linear_progressive(working, draw_w, draw_h, options.algorithm)
    } else {
        resize_rgba_premultiplied(working, draw_w, draw_h, options.algorithm)
    };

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

    apply_adaptive_unsharp_mask(
        &mut canvas,
        target_size,
        options.sharpen,
        options.adaptive_sharpen,
        options.algorithm,
    );
    apply_edge_alpha_crispness(
        &mut canvas,
        target_size,
        options.edge_crispness,
        options.algorithm,
    );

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
        Some(trim_transparent_bounds_with_threshold(
            source,
            options.trim_alpha_threshold,
        ))
    } else {
        None
    };
    let effective_source = trimmed_once.as_ref().unwrap_or(source);

    let mut results: Vec<(u32, RgbaImage)> = unique
        .par_iter()
        .map(|&size| {
            render_from_prepared(effective_source, size, options).map(|img| (size, img))
        })
        .collect::<Result<Vec<_>, AppError>>()?;
    results.sort_by_key(|(size, _)| *size);
    Ok(results)
}

/// Computes a normalized mean absolute Laplacian sharpness score (`0..=100`)
/// over visible (`alpha >= 64`) interior pixels.
pub fn measure_laplacian_sharpness(img: &RgbaImage) -> f32 {
    let w = img.width() as usize;
    let h = img.height() as usize;
    if w < 3 || h < 3 {
        return 0.0;
    }

    let raw = img.as_raw();
    let lum_at = |x: usize, y: usize| -> f32 {
        let base = (y * w + x) * 4;
        (0.2126 * raw[base] as f32 + 0.7152 * raw[base + 1] as f32 + 0.0722 * raw[base + 2] as f32)
            / 255.0
    };
    let alpha_at = |x: usize, y: usize| -> u8 { raw[(y * w + x) * 4 + 3] };

    let mut sum = 0.0f32;
    let mut count = 0u64;

    for y in 1..(h - 1) {
        for x in 1..(w - 1) {
            if alpha_at(x, y) < 64 {
                continue;
            }
            if alpha_at(x - 1, y) < 64
                || alpha_at(x + 1, y) < 64
                || alpha_at(x, y - 1) < 64
                || alpha_at(x, y + 1) < 64
            {
                continue;
            }
            let lap = 4.0 * lum_at(x, y)
                - lum_at(x - 1, y)
                - lum_at(x + 1, y)
                - lum_at(x, y - 1)
                - lum_at(x, y + 1);
            sum += lap.abs();
            count += 1;
        }
    }

    if count == 0 {
        return 0.0;
    }
    let mean = sum / count as f32;
    (mean * 250.0).clamp(0.0, 100.0)
}

fn detect_padding_percentage(img: &RgbaImage, threshold: u8) -> f32 {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return 0.0;
    }
    let Some((min_x, min_y, max_x, max_y)) = find_opaque_bounds(img, threshold) else {
        return 0.0;
    };
    let content_w = (max_x - min_x + 1) as f32;
    let content_h = (max_y - min_y + 1) as f32;
    let pad_w = 1.0 - (content_w / w as f32);
    let pad_h = 1.0 - (content_h / h as f32);
    ((pad_w.min(pad_h)).max(0.0) * 100.0).clamp(0.0, 95.0)
}

fn detect_pixel_art(img: &RgbaImage) -> bool {
    let (w, h) = img.dimensions();
    if w.max(h) > 64 {
        return false;
    }
    let total = (w as usize) * (h as usize);
    if total == 0 {
        return false;
    }
    let mut colors: HashSet<[u8; 4]> = HashSet::new();
    let mut semi_alpha = 0usize;
    for px in img.pixels() {
        if px[3] > 0 && px[3] < 255 {
            semi_alpha += 1;
        }
        if colors.len() <= 128 {
            colors.insert(px.0);
        }
    }
    let semi_ratio = semi_alpha as f32 / total as f32;
    colors.len() <= 128 && semi_ratio < 0.08
}

/// Analyzes the loaded source image and calibrates sharpness, linear-light
/// resampling, optical margin trimming, and edge firmness for crisp Windows icons.
/// Returns real baseline vs calibrated 32×32 Laplacian sharpness scores.
pub fn auto_calibrate(
    source: &RgbaImage,
    is_vector: bool,
    is_icns: bool,
    current: &TransformOptions,
) -> CalibrationReport {
    let (w, h) = source.dimensions();
    let max_dim = w.max(h);
    let is_pixel_art = !is_vector && detect_pixel_art(source);
    let detected_padding_pct = (detect_padding_percentage(source, 16) * 10.0).round() / 10.0;
    let source_sharpness = measure_laplacian_sharpness(source);

    // Preserve user canvas preferences (background, rounded corners, offsets).
    let mut rec = current.clone();
    rec.maintain_aspect_ratio = true;
    rec.scale = 1.0;
    rec.zoom = 1.0;
    rec.trim_alpha_threshold = 16;

    let mut reasons = Vec::new();
    let profile_name: String;

    if is_pixel_art {
        profile_name = "Pixel Art / Retro".to_string();
        rec.algorithm = ResizeAlgorithm::Nearest;
        rec.fit_mode = FitMode::Contain;
        rec.trim_transparent = detected_padding_pct >= 6.0;
        rec.sharpen = 0.0;
        rec.adaptive_sharpen = false;
        rec.edge_crispness = 0.0;
        rec.linear_light = false;
        reasons.push(
            "Se detectó arte pixelado: Nearest Neighbor conserva bordes exactos sin difuminar."
                .to_string(),
        );
    } else {
        rec.algorithm = ResizeAlgorithm::Lanczos;
        rec.linear_light = true;
        rec.adaptive_sharpen = true;

        if is_vector {
            profile_name = "Vectorial SVG de alta precisión".to_string();
            rec.sharpen = 0.35;
            rec.edge_crispness = 0.25;
            reasons.push(
                "Fuente vectorial: enfoque sutil (35 %) y luz lineal para líneas nítidas."
                    .to_string(),
            );
        } else if is_icns || max_dim >= 512 {
            profile_name = if is_icns {
                "Icono macOS ICNS → Windows".to_string()
            } else {
                "Alta resolución → ICO".to_string()
            };
            rec.sharpen = 0.50;
            rec.edge_crispness = 0.30;
            reasons.push(format!(
                "Reducción fuerte ({w}×{h} px): reescalado progresivo en luz lineal para evitar ringing."
            ));
            reasons.push(
                "Enfoque adaptativo al 50 % + firmeza de bordes al 30 % para capas de 16–48 px."
                    .to_string(),
            );
        } else if max_dim >= 200 {
            profile_name = "Imagen estándar → ICO".to_string();
            rec.sharpen = 0.42;
            rec.edge_crispness = 0.22;
            reasons.push(
                "Reescalado Lanczos en luz lineal con enfoque adaptativo equilibrado (42 %)."
                    .to_string(),
            );
        } else {
            profile_name = "Fuente compacta / suave".to_string();
            rec.sharpen = if source_sharpness < 12.0 { 0.62 } else { 0.48 };
            rec.edge_crispness = 0.28;
            reasons.push(format!(
                "Fuente compacta ({w}×{h} px): refuerzo de enfoque adaptativo ({:.0} %).",
                rec.sharpen * 100.0
            ));
        }

        // Only add extra sharpening boost for noticeably soft large images.
        if !is_vector && max_dim >= 200 && source_sharpness < 8.0 {
            rec.sharpen = (rec.sharpen + 0.15).min(0.85);
            reasons.push(
                "La imagen original es suave: se elevó el enfoque para compensar pérdida de detalle."
                    .to_string(),
            );
        }

        if detected_padding_pct >= 6.0 {
            rec.trim_transparent = true;
            rec.fit_mode = FitMode::Auto;
            reasons.push(format!(
                "Margen transparente detectado (~{detected_padding_pct:.1} %): recorte óptico activado (umbral alfa 16) para ganar nitidez en Windows."
            ));
        } else {
            rec.trim_transparent = false;
            rec.fit_mode = FitMode::Contain;
            reasons.push(
                "El arte aprovecha bien el lienzo: se mantiene ajuste completo sin recortar bordes."
                    .to_string(),
            );
        }
    }

    // Measure real 32×32 baseline (legacy unsharpened sRGB) vs calibrated output.
    let baseline_opts = TransformOptions {
        algorithm: ResizeAlgorithm::Lanczos,
        fit_mode: FitMode::Contain,
        maintain_aspect_ratio: true,
        trim_transparent: false,
        scale: 1.0,
        zoom: 1.0,
        offset_x: 0.0,
        offset_y: 0.0,
        background_mode: current.background_mode,
        background_color: current.background_color.clone(),
        corner_radius: current.corner_radius,
        sharpen: 0.0,
        adaptive_sharpen: false,
        edge_crispness: 0.0,
        linear_light: false,
        trim_alpha_threshold: 1,
    };

    let baseline_sharpness = render_single_size(source, 32, &baseline_opts)
        .map(|img| measure_laplacian_sharpness(&img))
        .unwrap_or(0.0);
    let calibrated_sharpness = render_single_size(source, 32, &rec)
        .map(|img| measure_laplacian_sharpness(&img))
        .unwrap_or(0.0);

    CalibrationReport {
        recommended_options: rec,
        profile_name,
        detected_padding_pct,
        source_sharpness_score: source_sharpness.round() as u32,
        calibrated_sharpness_score: calibrated_sharpness.round() as u32,
        baseline_sharpness_score: baseline_sharpness.round() as u32,
        reasons,
    }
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

    fn sample_detailed_macos_icon(size: u32) -> RgbaImage {
        let mut img = RgbaImage::from_pixel(size, size, Rgba([0, 0, 0, 0]));
        let pad = size / 8;
        let inner = size - pad * 2;
        // Faint drop shadow margin (alpha = 8) that optical trim should ignore.
        let shadow_pad = pad.saturating_sub(size / 24);
        for y in shadow_pad..(size - shadow_pad) {
            for x in shadow_pad..(size - shadow_pad) {
                img.put_pixel(x, y, Rgba([0, 0, 0, 8]));
            }
        }
        // Detailed high-contrast interior icon tile.
        for y in pad..(pad + inner) {
            for x in pad..(pad + inner) {
                let lx = x - pad;
                let ly = y - pad;
                let border = lx < inner / 12
                    || ly < inner / 12
                    || lx >= inner - inner / 12
                    || ly >= inner - inner / 12;
                let stripe = ((lx / (inner / 10).max(1)) + (ly / (inner / 10).max(1))).is_multiple_of(2);
                if border {
                    img.put_pixel(x, y, Rgba([226, 232, 240, 255]));
                } else if stripe {
                    img.put_pixel(x, y, Rgba([37, 99, 235, 255]));
                } else {
                    img.put_pixel(x, y, Rgba([15, 23, 42, 255]));
                }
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
            assert_eq!(frames.len(), STANDARD_RESOLUTIONS.len());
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
    fn premultiplied_and_linear_light_resize_avoid_dark_halos() {
        let mut src = RgbaImage::from_pixel(64, 64, Rgba([0, 0, 0, 0]));
        for y in 0..64 {
            for x in 0..32 {
                src.put_pixel(x, y, Rgba([255, 255, 255, 255]));
            }
        }

        for out in [
            resize_rgba_premultiplied(&src, 32, 32, ResizeAlgorithm::Bilinear),
            resize_rgba_linear_progressive(&src, 16, 16, ResizeAlgorithm::Lanczos),
        ] {
            let mut saw_semi = false;
            for px in out.pixels() {
                if px[3] > 10 && px[3] < 245 {
                    saw_semi = true;
                    assert!(
                        px[0] >= 245 && px[1] >= 245 && px[2] >= 245,
                        "Expected pure white RGB on semi-transparent edge, got {px:?}"
                    );
                }
            }
            assert!(saw_semi, "Expected anti-aliased edge pixels in resized output");
        }
    }

    #[test]
    fn linear_progressive_preserves_midtone_luminance_better_than_darkening() {
        // Fine 1px black/white checkerboard has true 50% linear luminance (~188 sRGB, not 128).
        let mut src = RgbaImage::new(64, 64);
        for (x, y, px) in src.enumerate_pixels_mut() {
            let white = (x + y) % 2 == 0;
            *px = if white {
                Rgba([255, 255, 255, 255])
            } else {
                Rgba([0, 0, 0, 255])
            };
        }
        let out = resize_rgba_linear_progressive(&src, 8, 8, ResizeAlgorithm::Bilinear);
        let center = out.get_pixel(4, 4);
        assert!(
            center[0] >= 175 && center[0] <= 200,
            "Expected linear average ~188 sRGB, got {:?}",
            center
        );
    }

    #[test]
    fn adaptive_unsharp_mask_increases_sharpness_without_touching_transparency() {
        let src = sample_detailed_macos_icon(512);
        let base_opts = TransformOptions {
            sharpen: 0.0,
            edge_crispness: 0.0,
            linear_light: false,
            trim_transparent: true,
            trim_alpha_threshold: 16,
            ..Default::default()
        };
        let sharp_opts = TransformOptions {
            sharpen: 0.55,
            adaptive_sharpen: true,
            edge_crispness: 0.30,
            linear_light: true,
            trim_transparent: true,
            trim_alpha_threshold: 16,
            ..Default::default()
        };

        let base_img = render_single_size(&src, 32, &base_opts).unwrap();
        let sharp_img = render_single_size(&src, 32, &sharp_opts).unwrap();

        let base_score = measure_laplacian_sharpness(&base_img);
        let sharp_score = measure_laplacian_sharpness(&sharp_img);
        assert!(
            sharp_score > base_score,
            "Expected sharpened score ({sharp_score}) > baseline ({base_score})"
        );

        // Verify unsharp mask alone preserves every pixel's alpha channel bit-for-bit.
        let mut unsharp_only = base_img.clone();
        unsharp_only.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
        let alpha_before: Vec<u8> = unsharp_only.pixels().map(|p| p[3]).collect();
        apply_adaptive_unsharp_mask(&mut unsharp_only, 32, 0.75, true, ResizeAlgorithm::Lanczos);
        let alpha_after: Vec<u8> = unsharp_only.pixels().map(|p| p[3]).collect();
        assert_eq!(alpha_before, alpha_after);
        assert_eq!(unsharp_only.get_pixel(0, 0), &Rgba([0, 0, 0, 0]));
    }

    #[test]
    fn optical_trim_threshold_removes_faint_macos_shadow_margin() {
        let src = sample_detailed_macos_icon(256);
        let loose = trim_transparent_bounds_with_threshold(&src, 1);
        let optical = trim_transparent_bounds_with_threshold(&src, 16);
        assert!(
            optical.width() < loose.width() && optical.height() < loose.height(),
            "Expected optical trim ({}x{}) tighter than loose trim ({}x{})",
            optical.width(),
            optical.height(),
            loose.width(),
            loose.height()
        );
    }

    #[test]
    fn auto_calibrate_detects_pixel_art_and_macos_padding_while_preserving_user_style() {
        // 1) Pixel art icon (16×16, 2 colors, hard alpha).
        let mut sprite = RgbaImage::from_pixel(16, 16, Rgba([0, 0, 0, 0]));
        for y in 2..14 {
            for x in 2..14 {
                sprite.put_pixel(x, y, Rgba([59, 130, 246, 255]));
            }
        }
        let user_opts = TransformOptions {
            background_mode: BackgroundMode::SolidColor,
            background_color: "#112233".to_string(),
            corner_radius: 18.0,
            offset_x: 3.0,
            offset_y: -2.0,
            ..Default::default()
        };
        let sprite_report = auto_calibrate(&sprite, false, false, &user_opts);
        assert_eq!(sprite_report.recommended_options.algorithm, ResizeAlgorithm::Nearest);
        assert_eq!(sprite_report.recommended_options.sharpen, 0.0);
        assert_eq!(sprite_report.recommended_options.background_color, "#112233");
        assert_eq!(sprite_report.recommended_options.corner_radius, 18.0);
        assert_eq!(sprite_report.recommended_options.offset_x, 3.0);

        // 2) Padded 512×512 macOS-style icon.
        let mac_icon = sample_detailed_macos_icon(512);
        let mac_report = auto_calibrate(&mac_icon, false, true, &user_opts);
        assert_eq!(mac_report.recommended_options.algorithm, ResizeAlgorithm::Lanczos);
        assert!(mac_report.recommended_options.trim_transparent);
        assert_eq!(mac_report.recommended_options.fit_mode, FitMode::Auto);
        assert!(mac_report.detected_padding_pct >= 6.0);
        assert!(mac_report.calibrated_sharpness_score >= mac_report.baseline_sharpness_score);
        assert_eq!(mac_report.recommended_options.background_mode, BackgroundMode::SolidColor);
        assert_eq!(mac_report.recommended_options.corner_radius, 18.0);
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
        assert_eq!(img.get_pixel(32, 32)[3], 255);
        assert_eq!(img.get_pixel(0, 0)[3], 0);
    }
}
