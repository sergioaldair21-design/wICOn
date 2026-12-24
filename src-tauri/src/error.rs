use serde::Serialize;
use thiserror::Error;

/// Structured application error returned across Tauri IPC commands.
#[derive(Debug, Error)]
pub enum AppError {
    #[error("Error de lectura/escritura: {0}")]
    Io(String),

    #[error("Formato no compatible: {0}")]
    UnsupportedFormat(String),

    #[error("No se pudo decodificar la imagen: {0}")]
    Decode(String),

    #[error("Error al procesar SVG: {0}")]
    Svg(String),

    #[error("Error al leer archivo ICNS: {0}")]
    Icns(String),

    #[error("Error al generar archivo ICO: {0}")]
    Ico(String),

    #[error("Error al redimensionar la imagen: {0}")]
    Resize(String),

    #[error("Validación fallida: {0}")]
    Validation(String),

    #[error("No hay ninguna imagen cargada en el espacio de trabajo.")]
    NoActiveSession,

    #[error("Error en el procesamiento por lotes: {0}")]
    Batch(String),

    #[error("Error de configuración o persistencia: {0}")]
    Settings(String),

    #[error("Error de red o API de macOSicons: {0}")]
    Network(String),

    #[error("La operación fue cancelada.")]
    Cancelled,
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            AppError::Io(_) => "IO_ERROR",
            AppError::UnsupportedFormat(_) => "UNSUPPORTED_FORMAT",
            AppError::Decode(_) => "DECODE_ERROR",
            AppError::Svg(_) => "SVG_ERROR",
            AppError::Icns(_) => "ICNS_ERROR",
            AppError::Ico(_) => "ICO_ERROR",
            AppError::Resize(_) => "RESIZE_ERROR",
            AppError::Validation(_) => "VALIDATION_ERROR",
            AppError::NoActiveSession => "NO_ACTIVE_SESSION",
            AppError::Batch(_) => "BATCH_ERROR",
            AppError::Settings(_) => "SETTINGS_ERROR",
            AppError::Network(_) => "NETWORK_ERROR",
            AppError::Cancelled => "CANCELLED",
        }
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        AppError::Io(err.to_string())
    }
}

#[derive(Serialize)]
struct SerializedError {
    code: &'static str,
    message: String,
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        SerializedError {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}
