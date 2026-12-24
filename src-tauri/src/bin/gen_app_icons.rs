use std::fs;
use std::path::PathBuf;

use windows_icon_studio_lib::ico_generator::{generate_ico_bytes, validate_ico_bytes};
use windows_icon_studio_lib::models::{TransformOptions, STANDARD_RESOLUTIONS};
use windows_icon_studio_lib::resize_engine::render_all_resolutions;
use windows_icon_studio_lib::svg_processor::rasterize_svg;

fn main() {
    let icons_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("icons");
    let svg_path = icons_dir.join("app-icon.svg");
    let svg_bytes = fs::read(&svg_path).expect("No se pudo leer app-icon.svg");

    let master = rasterize_svg(&svg_bytes, 1024).expect("Error rasterizando app-icon.svg");
    let frames = render_all_resolutions(&master, &STANDARD_RESOLUTIONS, &TransformOptions::default())
        .expect("Error generando resoluciones del icono");
    let ico_bytes = generate_ico_bytes(&frames, false).expect("Error generando icon.ico");
    let report = validate_ico_bytes(&ico_bytes, Some(&STANDARD_RESOLUTIONS))
        .expect("Error validando icon.ico");
    assert!(
        report.is_valid
            && !report.all_png_encoded
            && report.entry_count == STANDARD_RESOLUTIONS.len()
    );

    let out_ico = icons_dir.join("icon.ico");
    fs::write(&out_ico, &ico_bytes).expect("No se pudo escribir icon.ico");

    // Also refresh 32x32, 128x128, 128x128@2x PNGs from our own engine.
    for (size, filename) in [(32, "32x32.png"), (128, "128x128.png"), (256, "128x128@2x.png")] {
        let (_, img) = frames.iter().find(|(s, _)| *s == size).unwrap();
        img.save(icons_dir.join(filename)).expect("Error guardando PNG de app");
    }

    println!(
        "Generado {} ({} bytes, {} capas Windows BMP+PNG: {:?})",
        out_ico.display(),
        ico_bytes.len(),
        report.entry_count,
        report.entries.iter().map(|e| e.width).collect::<Vec<_>>()
    );
}
