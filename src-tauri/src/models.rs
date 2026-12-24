use serde::{Deserialize, Serialize};

/// Resoluciones estándar obligatorias para archivos ICO de Windows.
pub const STANDARD_RESOLUTIONS: [u32; 12] = [16, 20, 24, 32, 40, 48, 60, 64, 72, 96, 128, 256];

pub const CURRENT_SETTINGS_SCHEMA_VERSION: u32 = 2;

fn default_legacy_schema_version() -> u32 {
    1
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ResizeAlgorithm {
    #[default]
    Lanczos,
    Bicubic,
    Bilinear,
    Nearest,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FitMode {
    Auto,
    #[default]
    Contain,
    Cover,
    Stretch,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BackgroundMode {
    #[default]
    Transparent,
    SolidColor,
}

pub fn default_sharpen() -> f32 {
    0.45
}

pub fn default_true() -> bool {
    true
}

pub fn default_edge_crispness() -> f32 {
    0.25
}

pub fn default_trim_alpha_threshold() -> u8 {
    16
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransformOptions {
    pub algorithm: ResizeAlgorithm,
    pub fit_mode: FitMode,
    pub maintain_aspect_ratio: bool,
    pub trim_transparent: bool,
    pub scale: f32,
    pub zoom: f32,
    /// Desplazamiento horizontal en porcentaje del lienzo (-100..=100).
    pub offset_x: f32,
    /// Desplazamiento vertical en porcentaje del lienzo (-100..=100).
    pub offset_y: f32,
    pub background_mode: BackgroundMode,
    pub background_color: String,
    /// Radio de esquinas redondeadas en porcentaje de la mitad del lado (0..=50).
    pub corner_radius: f32,
    /// Intensidad de enfoque (Unsharp Mask en luminancia) entre 0.0 y 1.0.
    #[serde(default = "default_sharpen")]
    pub sharpen: f32,
    /// Ajusta la fuerza de enfoque automáticamente según la resolución objetivo (16–256 px).
    #[serde(default = "default_true")]
    pub adaptive_sharpen: bool,
    /// Firmeza de bordes semitransparentes para capas pequeñas (<= 64 px), entre 0.0 y 1.0.
    #[serde(default = "default_edge_crispness")]
    pub edge_crispness: f32,
    /// Reescalado progresivo en espacio de luz lineal (sRGB -> lineal -> sRGB).
    #[serde(default = "default_true")]
    pub linear_light: bool,
    /// Umbral alfa mínimo (1..=255) al recortar márgenes transparentes y sombras difusas.
    #[serde(default = "default_trim_alpha_threshold")]
    pub trim_alpha_threshold: u8,
}

impl Default for TransformOptions {
    fn default() -> Self {
        Self {
            algorithm: ResizeAlgorithm::Lanczos,
            fit_mode: FitMode::Contain,
            maintain_aspect_ratio: true,
            trim_transparent: false,
            scale: 1.0,
            zoom: 1.0,
            offset_x: 0.0,
            offset_y: 0.0,
            background_mode: BackgroundMode::Transparent,
            background_color: "#0F172A".to_string(),
            corner_radius: 0.0,
            sharpen: default_sharpen(),
            adaptive_sharpen: true,
            edge_crispness: default_edge_crispness(),
            linear_light: true,
            trim_alpha_threshold: default_trim_alpha_threshold(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalibrationReport {
    pub recommended_options: TransformOptions,
    pub profile_name: String,
    pub detected_padding_pct: f32,
    pub source_sharpness_score: u32,
    pub calibrated_sharpness_score: u32,
    pub baseline_sharpness_score: u32,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceImageInfo {
    pub file_name: String,
    pub file_path: Option<String>,
    pub format: String,
    pub width: u32,
    pub height: u32,
    pub file_size_bytes: u64,
    pub has_alpha: bool,
    pub is_vector: bool,
    pub is_icns: bool,
    pub active_icns_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IcnsEntryInfo {
    pub index: usize,
    pub os_type: String,
    pub icon_type_name: String,
    pub width: u32,
    pub height: u32,
    pub screen_width: u32,
    pub screen_height: u32,
    pub density: u32,
    pub has_alpha: bool,
    pub is_recommended: bool,
    pub thumbnail_data_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IcnsInspectionResult {
    pub file_name: String,
    pub entries: Vec<IcnsEntryInfo>,
    pub recommended_index: usize,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadImageResponse {
    pub source_info: SourceImageInfo,
    pub icns_inspection: Option<IcnsInspectionResult>,
    pub source_preview_data_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolutionPreview {
    pub size: u32,
    pub data_url: String,
    pub png_bytes: usize,
    pub has_alpha: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderPreviewResult {
    pub canvas_data_url: String,
    pub resolutions: Vec<ResolutionPreview>,
    pub estimated_ico_bytes: usize,
    pub has_transparency: bool,
    pub included_sizes: Vec<u32>,
    pub render_time_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    #[default]
    Ico,
    Png,
    PngTransparent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportOptions {
    pub format: ExportFormat,
    pub output_path: String,
    pub resolutions: Vec<u32>,
    pub transform: TransformOptions,
    pub png_size: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IcoEntryReport {
    pub width: u32,
    pub height: u32,
    pub is_png: bool,
    pub bits_per_pixel: u16,
    pub byte_size: usize,
    pub has_alpha: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IcoValidationReport {
    pub is_valid: bool,
    pub entry_count: usize,
    pub all_png_encoded: bool,
    pub has_transparency: bool,
    pub missing_expected_sizes: Vec<u32>,
    pub entries: Vec<IcoEntryReport>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub output_path: String,
    pub format: ExportFormat,
    pub file_size_bytes: u64,
    pub resolution_count: usize,
    pub width: u32,
    pub height: u32,
    pub has_transparency: bool,
    pub validation: Option<IcoValidationReport>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchJobConfig {
    pub input_paths: Vec<String>,
    pub output_dir: String,
    pub export_format: ExportFormat,
    pub resolutions: Vec<u32>,
    pub transform: TransformOptions,
    pub png_size: Option<u32>,
    pub overwrite: bool,
    #[serde(default)]
    pub auto_calibrate: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BatchItemStatus {
    Pending,
    Processing,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchItemResult {
    pub input_path: String,
    pub file_name: String,
    pub output_path: Option<String>,
    pub status: BatchItemStatus,
    pub source_dimensions: Option<(u32, u32)>,
    pub resolution_count: usize,
    pub file_size_bytes: Option<u64>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchProgressEvent {
    pub job_id: String,
    pub completed: usize,
    pub total: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub item: BatchItemResult,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchSummary {
    pub job_id: String,
    pub output_dir: String,
    pub total: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub cancelled: bool,
    pub elapsed_ms: u64,
    pub items: Vec<BatchItemResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: String,
    pub timestamp: String,
    pub source_name: String,
    pub source_path: Option<String>,
    pub output_path: String,
    pub format: ExportFormat,
    pub resolutions: Vec<u32>,
    pub file_size_bytes: u64,
    pub has_transparency: bool,
    pub algorithm: ResizeAlgorithm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ThemeMode {
    #[default]
    Dark,
    Light,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: ThemeMode,
    pub default_output_dir: Option<String>,
    pub default_resolutions: Vec<u32>,
    pub default_algorithm: ResizeAlgorithm,
    pub default_fit_mode: FitMode,
    pub encode_all_as_png: bool,
    pub overwrite_existing_files: bool,
    pub macosicons_api_key: Option<String>,
    #[serde(default = "default_true")]
    pub auto_calibrate_on_import: bool,
    #[serde(default = "default_sharpen")]
    pub default_sharpen: f32,
    #[serde(default = "default_true")]
    pub default_adaptive_sharpen: bool,
    #[serde(default = "default_edge_crispness")]
    pub default_edge_crispness: f32,
    #[serde(default = "default_true")]
    pub default_linear_light: bool,
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
    #[serde(default)]
    pub auto_install_updates: bool,
    #[serde(default = "default_legacy_schema_version")]
    pub settings_schema_version: u32,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeMode::Dark,
            default_output_dir: None,
            default_resolutions: STANDARD_RESOLUTIONS.to_vec(),
            default_algorithm: ResizeAlgorithm::Lanczos,
            default_fit_mode: FitMode::Contain,
            encode_all_as_png: false,
            overwrite_existing_files: false,
            macosicons_api_key: None,
            auto_calibrate_on_import: true,
            default_sharpen: default_sharpen(),
            default_adaptive_sharpen: true,
            default_edge_crispness: default_edge_crispness(),
            default_linear_light: true,
            auto_check_updates: true,
            auto_install_updates: false,
            settings_schema_version: CURRENT_SETTINGS_SCHEMA_VERSION,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacOsIconHit {
    pub app_name: String,
    pub low_res_png_url: Option<String>,
    pub icns_url: Option<String>,
    pub ios_url: Option<String>,
    pub category: Option<String>,
    pub credit: Option<String>,
    pub credit_url: Option<String>,
    pub downloads: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacOsIconsSearchResult {
    pub hits: Vec<MacOsIconHit>,
    pub query: String,
    pub total_hits: u64,
    pub page: u32,
    pub total_pages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacOsIconsCapabilityStatus {
    pub has_official_api: bool,
    pub api_key_configured: bool,
    pub endpoint: String,
    pub developers_url: String,
    pub browse_url: String,
    pub offline_capable: bool,
    pub summary: String,
    pub free_tier_note: String,
}
