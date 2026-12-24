use icns::{IconFamily, IconType, Image as IcnsImage, PixelFormat};
use image::{ImageFormat, Rgba, RgbaImage};
use windows_icon_studio_lib::export_manager::export_single;
use windows_icon_studio_lib::ico_generator::validate_ico_bytes;
use windows_icon_studio_lib::image_processor::{build_preview_bundle, load_from_bytes, select_icns_entry};
use windows_icon_studio_lib::models::{
    BackgroundMode, ExportFormat, ExportOptions, FitMode, ResizeAlgorithm, TransformOptions,
    STANDARD_RESOLUTIONS,
};
use windows_icon_studio_lib::svg_processor::rasterize_svg;

fn sample_rgba(size: u32, with_alpha: bool) -> RgbaImage {
    let mut img = RgbaImage::new(size, size);
    for (x, y, px) in img.enumerate_pixels_mut() {
        let margin = size / 8;
        if with_alpha && (x < margin || y < margin || x >= size - margin || y >= size - margin) {
            *px = Rgba([0, 0, 0, 0]);
        } else {
            *px = Rgba([
                ((x * 255) / size.max(1)) as u8,
                ((y * 255) / size.max(1)) as u8,
                220,
                255,
            ]);
        }
    }
    img
}

fn encode_format(img: &RgbaImage, fmt: ImageFormat) -> Vec<u8> {
    let mut buf = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut buf);
    match fmt {
        ImageFormat::Jpeg => {
            image::DynamicImage::ImageRgba8(img.clone())
                .to_rgb8()
                .write_to(&mut cursor, fmt)
                .unwrap();
        }
        ImageFormat::Bmp => {
            image::DynamicImage::ImageRgba8(img.clone())
                .to_rgb8()
                .write_to(&mut cursor, fmt)
                .unwrap();
        }
        _ => {
            img.write_to(&mut cursor, fmt).unwrap();
        }
    }
    buf
}

#[test]
fn decodes_all_required_input_formats_and_exports_multi_res_ico() {
    let dir = tempfile::tempdir().unwrap();
    let rgba = sample_rgba(256, true);
    let opaque = sample_rgba(256, false);

    let fixtures: Vec<(&str, Vec<u8>, bool)> = vec![
        ("sample.png", encode_format(&rgba, ImageFormat::Png), true),
        ("sample.jpg", encode_format(&opaque, ImageFormat::Jpeg), false),
        ("sample.webp", encode_format(&rgba, ImageFormat::WebP), true),
        ("sample.bmp", encode_format(&opaque, ImageFormat::Bmp), false),
        ("sample.tiff", encode_format(&rgba, ImageFormat::Tiff), true),
        (
            "sample.svg",
            br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
                <rect x="16" y="16" width="96" height="96" rx="24" fill="#3B82F6"/>
            </svg>"##
                .to_vec(),
            true,
        ),
    ];

    for (name, bytes, expect_alpha) in fixtures {
        let (session, _) = load_from_bytes(name, &bytes, None)
            .unwrap_or_else(|e| panic!("load {name}: {e}"));
        assert_eq!(session.source_info.has_alpha, expect_alpha, "alpha mismatch for {name}");

        let preview = build_preview_bundle(
            &session,
            &TransformOptions::default(),
            &STANDARD_RESOLUTIONS,
            false,
        )
        .unwrap_or_else(|e| panic!("preview {name}: {e}"));
        assert_eq!(preview.resolutions.len(), STANDARD_RESOLUTIONS.len());
        assert!(preview.estimated_ico_bytes > 500);
        assert!(preview.canvas_data_url.starts_with("data:image/png;base64,"));

        let out_ico = dir.path().join(format!("{name}.ico"));
        let exported = export_single(
            &session.active_image,
            None,
            name,
            &ExportOptions {
                format: ExportFormat::Ico,
                output_path: out_ico.to_string_lossy().to_string(),
                resolutions: STANDARD_RESOLUTIONS.to_vec(),
                transform: TransformOptions {
                    algorithm: ResizeAlgorithm::Lanczos,
                    fit_mode: FitMode::Contain,
                    ..Default::default()
                },
                png_size: None,
            },
            false,
            false,
        )
        .unwrap_or_else(|e| panic!("export {name}: {e}"));

        assert_eq!(exported.resolution_count, STANDARD_RESOLUTIONS.len());
        let written_bytes = std::fs::read(&out_ico).unwrap();
        let report = validate_ico_bytes(&written_bytes, Some(&STANDARD_RESOLUTIONS)).unwrap();
        assert!(report.is_valid);
        assert!(!report.all_png_encoded);
        assert_eq!(report.entry_count, STANDARD_RESOLUTIONS.len());
        for entry in &report.entries {
            if entry.width < 256 {
                assert!(!entry.is_png, "expected DIB for {}px in {name}", entry.width);
            } else {
                assert!(entry.is_png, "expected PNG for 256px in {name}");
            }
        }
        if expect_alpha {
            assert!(report.has_transparency, "expected transparency preserved for {name}");
        }
    }
}

#[test]
fn icns_end_to_end_picks_largest_entry_allows_switching_and_exports_ico() {
    let mut family = IconFamily::new();
    for (size, icon_type, fill) in [
        (16u32, IconType::RGBA32_16x16, Rgba([255, 0, 0, 255])),
        (32u32, IconType::RGBA32_32x32, Rgba([0, 255, 0, 255])),
        (256u32, IconType::RGBA32_256x256, Rgba([255, 165, 0, 255])),
        (512u32, IconType::RGBA32_512x512, Rgba([59, 130, 246, 255])),
        (1024u32, IconType::RGBA32_512x512_2x, Rgba([16, 185, 129, 255])),
    ] {
        let mut img = RgbaImage::from_pixel(size, size, fill);
        img.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
        let icns_img = IcnsImage::from_data(PixelFormat::RGBA, size, size, img.into_raw()).unwrap();
        family.add_icon_with_type(&icns_img, icon_type).unwrap();
    }
    let mut icns_bytes = Vec::new();
    family.write(&mut icns_bytes).unwrap();

    let (mut session, inspection_opt) = load_from_bytes("App.icns", &icns_bytes, None).unwrap();
    let inspection = inspection_opt.unwrap();
    assert_eq!(inspection.entries.len(), 5);
    assert_eq!(session.source_info.width, 1024);
    assert_eq!(session.source_info.height, 1024);
    assert!(session.source_info.has_alpha);

    // User can manually switch to the 512px entry.
    let updated_info = select_icns_entry(&mut session, 1).unwrap();
    assert_eq!(updated_info.width, 512);
    assert_eq!(updated_info.active_icns_index, Some(1));

    // Switch back to best (1024px) and export ICO + transparent PNG.
    select_icns_entry(&mut session, 0).unwrap();
    let dir = tempfile::tempdir().unwrap();
    let out_ico = dir.path().join("App.ico");
    let out_png = dir.path().join("App-transparent.png");

    let ico_res = export_single(
        &session.active_image,
        None,
        "App.icns",
        &ExportOptions {
            format: ExportFormat::Ico,
            output_path: out_ico.to_string_lossy().to_string(),
            resolutions: STANDARD_RESOLUTIONS.to_vec(),
            transform: TransformOptions::default(),
            png_size: None,
        },
        false,
        false,
    )
    .unwrap();
    assert_eq!(ico_res.resolution_count, STANDARD_RESOLUTIONS.len());
    assert!(ico_res.has_transparency);
    let validation = ico_res.validation.as_ref().unwrap();
    assert!(validation.is_valid);
    assert!(!validation.all_png_encoded);

    let png_res = export_single(
        &session.active_image,
        None,
        "App.icns",
        &ExportOptions {
            format: ExportFormat::PngTransparent,
            output_path: out_png.to_string_lossy().to_string(),
            resolutions: vec![],
            transform: TransformOptions {
                background_mode: BackgroundMode::SolidColor,
                background_color: "#FFFFFF".to_string(),
                ..Default::default()
            },
            png_size: Some(256),
        },
        true,
        false,
    )
    .unwrap();
    assert_eq!(png_res.width, 256);
    assert!(png_res.has_transparency);
}

#[test]
fn svg_rasterizer_demultiplies_semi_transparent_pixels() {
    let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <rect x="0" y="0" width="100" height="100" fill="#FFFFFF" fill-opacity="0.5"/>
    </svg>"##;
    let img = rasterize_svg(svg, 64).unwrap();
    assert_eq!(img.dimensions(), (64, 64));
    let center = img.get_pixel(32, 32);
    // Straight RGBA must keep white channels (~255), not premultiplied gray (~128).
    assert!(center[0] >= 250 && center[1] >= 250 && center[2] >= 250, "got {center:?}");
    assert!(center[3] >= 120 && center[3] <= 135, "got alpha {}", center[3]);
}
