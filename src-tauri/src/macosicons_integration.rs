use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::file_manager::{sanitize_file_stem, write_bytes_safely};
use crate::models::{MacOsIconHit, MacOsIconsCapabilityStatus, MacOsIconsSearchResult};

/// Endpoint oficial verificado de la API pública de macOSicons.com
/// Documentación oficial: https://macosicons.com/developers
/// Requiere una clave de API del usuario enviada en el encabezado `x-api-key`.
/// La aplicación NO almacena credenciales de Apple ni evade autenticación.
pub const MACOSICONS_API_SEARCH_URL: &str = "https://api.macosicons.com/api/v1/search";
pub const MACOSICONS_DEVELOPERS_URL: &str = "https://macosicons.com/developers";
pub const MACOSICONS_BROWSE_URL: &str = "https://macosicons.com/";

#[derive(Serialize)]
struct SearchRequestBody {
    query: String,
    limit: u32,
    page: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawSearchResponse {
    hits: Option<Vec<RawIconHit>>,
    query: Option<String>,
    total_hits: Option<u64>,
    page: Option<u32>,
    total_pages: Option<u32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawIconHit {
    app_name: Option<String>,
    low_res_png_url: Option<String>,
    icns_url: Option<String>,
    #[serde(rename = "iOSUrl")]
    ios_url: Option<String>,
    category: Option<String>,
    credit: Option<String>,
    credit_url: Option<String>,
    downloads: Option<u64>,
}

pub fn get_capability_status(api_key: Option<&str>) -> MacOsIconsCapabilityStatus {
    let api_key_configured = api_key.map(|k| !k.trim().is_empty()).unwrap_or(false);
    MacOsIconsCapabilityStatus {
        has_official_api: true,
        api_key_configured,
        endpoint: MACOSICONS_API_SEARCH_URL.to_string(),
        developers_url: MACOSICONS_DEVELOPERS_URL.to_string(),
        browse_url: MACOSICONS_BROWSE_URL.to_string(),
        offline_capable: true,
        summary: "macOSicons.com ofrece una API REST oficial documentada (POST /api/v1/search) autenticada con clave personal x-api-key. La importación manual de archivos .icns funciona completamente sin conexión.".to_string(),
        free_tier_note: "Plan gratuito oficial en macosicons.com/developers: 50 solicitudes/mes (sin credenciales de Apple).".to_string(),
    }
}

fn parse_search_response(raw_json: &str, fallback_query: &str) -> Result<MacOsIconsSearchResult, AppError> {
    let parsed: RawSearchResponse = serde_json::from_str(raw_json)
        .map_err(|err| AppError::Network(format!("Respuesta inesperada de la API: {err}")))?;

    let hits = parsed
        .hits
        .unwrap_or_default()
        .into_iter()
        .map(|h| MacOsIconHit {
            app_name: h.app_name.unwrap_or_else(|| "Sin nombre".to_string()),
            low_res_png_url: h.low_res_png_url,
            icns_url: h.icns_url,
            ios_url: h.ios_url,
            category: h.category,
            credit: h.credit,
            credit_url: h.credit_url,
            downloads: h.downloads,
        })
        .collect();

    Ok(MacOsIconsSearchResult {
        hits,
        query: parsed.query.unwrap_or_else(|| fallback_query.to_string()),
        total_hits: parsed.total_hits.unwrap_or(0),
        page: parsed.page.unwrap_or(1),
        total_pages: parsed.total_pages.unwrap_or(1),
    })
}

fn validate_download_url(url: &str) -> Result<(), AppError> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") {
        return Err(AppError::Validation(
            "Solo se permiten descargas HTTPS seguras.".to_string(),
        ));
    }
    Ok(())
}

/// Queries the official macOSicons.com REST API using the user's own API key.
pub async fn search_icons(
    query: &str,
    api_key: &str,
    limit: u32,
    page: u32,
) -> Result<MacOsIconsSearchResult, AppError> {
    let clean_query = query.trim();
    if clean_query.is_empty() {
        return Err(AppError::Validation(
            "Escribe el nombre de una aplicación para buscar.".to_string(),
        ));
    }
    let clean_key = api_key.trim();
    if clean_key.is_empty() {
        return Err(AppError::Network(
            "Configura tu clave API oficial de macOSicons.com en Configuración para buscar iconos en línea.".to_string(),
        ));
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|err| AppError::Network(format!("No se pudo inicializar el cliente HTTP: {err}")))?;

    let body = SearchRequestBody {
        query: clean_query.to_string(),
        limit: limit.clamp(1, 30),
        page: page.max(1),
    };

    let response = client
        .post(MACOSICONS_API_SEARCH_URL)
        .header("Content-Type", "application/json")
        .header("x-api-key", clean_key)
        .json(&body)
        .send()
        .await
        .map_err(|err| {
            AppError::Network(format!(
                "No se pudo conectar con macOSicons.com ({err}). Puedes continuar importando archivos .icns locales sin conexión."
            ))
        })?;

    let status = response.status();
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err(AppError::Network(
            "Clave API rechazada (401/403). Verifica tu clave oficial en macosicons.com/developers.".to_string(),
        ));
    }
    if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Err(AppError::Network(
            "Se alcanzó el límite mensual de solicitudes de la API (429). Importa archivos .icns manualmente.".to_string(),
        ));
    }
    if !status.is_success() {
        return Err(AppError::Network(format!(
            "La API de macOSicons respondió con error HTTP {}.",
            status.as_u16()
        )));
    }

    let text = response
        .text()
        .await
        .map_err(|err| AppError::Network(format!("Error leyendo respuesta de macOSicons: {err}")))?;

    parse_search_response(&text, clean_query)
}

/// Downloads an official icon asset (.icns preferred, .png fallback) over HTTPS
/// into the local app cache directory for offline conversion.
pub async fn download_icon_to_cache(url: &str, app_name: &str) -> Result<PathBuf, AppError> {
    validate_download_url(url)?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|err| AppError::Network(format!("No se pudo inicializar el cliente HTTP: {err}")))?;

    let response = client
        .get(url.trim())
        .send()
        .await
        .map_err(|err| AppError::Network(format!("Error al descargar icono: {err}")))?;

    if !response.status().is_success() {
        return Err(AppError::Network(format!(
            "Descarga fallida (HTTP {}).",
            response.status().as_u16()
        )));
    }

    let ext = if url.to_ascii_lowercase().contains(".icns") {
        "icns"
    } else if url.to_ascii_lowercase().contains(".webp") {
        "webp"
    } else {
        "png"
    };

    let bytes = response
        .bytes()
        .await
        .map_err(|err| AppError::Network(format!("Error leyendo bytes del icono: {err}")))?;

    if bytes.is_empty() {
        return Err(AppError::Network("El archivo descargado está vacío.".to_string()));
    }

    let cache_dir = dirs::cache_dir()
        .or_else(dirs::data_local_dir)
        .unwrap_or_else(std::env::temp_dir)
        .join("WindowsIconStudio")
        .join("macosicons");
    fs::create_dir_all(&cache_dir)?;

    let file_name = format!("{}.{ext}", sanitize_file_stem(app_name));
    let dest_path = cache_dir.join(file_name);
    write_bytes_safely(&dest_path, &bytes)?;

    Ok(dest_path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_official_search_response_shape() {
        let sample = r#"{
            "hits": [
                {
                    "appName": "Safari",
                    "lowResPngUrl": "https://s3.macosicons.com/safari.png",
                    "icnsUrl": "https://s3.macosicons.com/safari.icns",
                    "iOSUrl": "https://s3.macosicons.com/safari-ios.png",
                    "category": "Browser",
                    "credit": "Elías",
                    "creditUrl": "https://macosicons.com/u/elias",
                    "downloads": 7523
                }
            ],
            "query": "Safari",
            "totalHits": 42,
            "limit": 10,
            "offset": 0,
            "page": 1,
            "totalPages": 4
        }"#;
        let parsed = parse_search_response(sample, "Safari").unwrap();
        assert_eq!(parsed.total_hits, 42);
        assert_eq!(parsed.hits.len(), 1);
        assert_eq!(parsed.hits[0].app_name, "Safari");
        assert_eq!(parsed.hits[0].downloads, Some(7523));
        assert!(parsed.hits[0].icns_url.as_deref().unwrap().ends_with(".icns"));
    }

    #[test]
    fn rejects_non_https_download_urls() {
        assert!(validate_download_url("http://insecure.example/icon.icns").is_err());
        assert!(validate_download_url("file:///etc/passwd").is_err());
        assert!(validate_download_url("https://s3.macosicons.com/icon.icns").is_ok());
    }

    #[test]
    fn capability_status_reports_official_api_and_offline_support() {
        let status = get_capability_status(None);
        assert!(status.has_official_api);
        assert!(!status.api_key_configured);
        assert!(status.offline_capable);
        assert_eq!(status.endpoint, MACOSICONS_API_SEARCH_URL);
    }
}
