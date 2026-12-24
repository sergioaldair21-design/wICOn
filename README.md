# Windows Icon Studio

Aplicación profesional de escritorio para Windows (10 y 11) diseñada para convertir y optimizar iconos —especialmente archivos `.icns` de macOS y gráficos vectoriales `.svg`— en archivos `.ico` multirresolución de alta calidad.

## Stack tecnológico

- **Backend**: Rust, Tauri 2 (`2.13`), `image` (`0.25`), `icns` (`0.5`), `ico` (`0.6`), `resvg` (`0.51`), `rayon` (`1.12`), `tokio` (`1.55`), `reqwest` (`0.12`, TLS nativo).
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons.
- Todo el procesamiento de imágenes se ejecuta **100 % en local con Rust** (sin Python ni servicios externos obligatorios).

## Funcionalidades principales

1. **Conversor ICO multirresolución**:
   - Entradas compatibles: `PNG`, `JPG/JPEG`, `WEBP`, `SVG/SVGZ`, `ICNS`, `BMP`, `TIFF` (y lectura de `.ico`).
   - Salidas: `ICO` multirresolución (`16`, `24`, `32`, `48`, `64`, `128`, `256` px), `PNG` y `PNG con transparencia`.
   - Cada resolución se genera de forma independiente a partir de la imagen maestra y se incrusta en **PNG dentro del contenedor ICO** para conservar transparencia de 32 bits y máxima nitidez.
   - Validación estructural automática (`ico::IconDir::read` + decodificación de cada capa) antes de guardar en disco.
2. **Motor de redimensionamiento**:
   - Algoritmos: **Lanczos** (`Lanczos3`), **Bicubic** (`CatmullRom`), **Bilinear** (`Triangle`) y **Nearest Neighbor**.
   - Procesamiento con **alfa premultiplicado** para eliminar halos oscuros en bordes semitransparentes.
   - Controles en tiempo real: escala, zoom, posición horizontal/vertical (arrastre directo en el lienzo), ajuste automático con recorte de transparencia, ajustar al lienzo, rellenar lienzo, estirar, bloqueo de proporción, esquinas redondeadas anti-aliased y fondo transparente o color personalizado.
3. **Inspector especializado de archivos ICNS**:
   - Detecta todas las representaciones de imagen internas (`ic10`, `ic09`, `ic08`, `ic07`, `icp6`, etc.), incluyendo PNG y JPEG 2000.
   - Prioriza automáticamente la capa de mayor resolución y calidad con canal alfa (nunca selecciona primero una miniatura de `16×16`).
   - Permite elegir manualmente cualquier otra capa como fuente maestra.
4. **Simulador de iconos de Windows 10/11**:
   - Vista en cuadrícula real de todas las capas seleccionadas (`16–256 px`).
   - Simulación interactiva de escritorio de Windows 11 con tamaños pequeños, lista/barra, medianos, grandes y muy grandes, además de la barra de tareas con el icono real fijado.
5. **Conversión por lotes paralela**:
   - Drag & Drop nativo de archivos y carpetas completas.
   - Ejecución en paralelo con **Rayon** y eventos de progreso en tiempo real sin bloquear la interfaz.
   - Detección de errores individual por archivo, cancelación, conservación de nombres originales y carpeta de destino configurable.
6. **Historial y configuración persistentes**:
   - Historial local JSON (`history.json`) y preferencias (`settings.json`) en los directorios estándar del sistema operativo.
   - Modo oscuro predeterminado y modo claro opcional.

## Evaluación e integración con macOSicons.com

Tras verificar la documentación oficial en [macosicons.com/developers](https://macosicons.com/developers):

- **Sí existe una API REST oficial** (`POST https://api.macosicons.com/api/v1/search`) autenticada mediante el encabezado personal `x-api-key` (plan gratuito oficial: 50 solicitudes/mes).
- **No** se utilizan credenciales de Apple ni se evade ninguna autenticación.
- El módulo `src-tauri/src/macosicons_integration.rs` implementa esta API de forma **opcional**: basta con añadir la clave en *Configuración*.
- Si no se configura una clave o no hay conexión a internet, la aplicación sigue funcionando al 100 % mediante importación local de archivos `.icns`.

## Arquitectura del proyecto

```text
src-tauri/src/
├── batch_processor.rs         # Lotes paralelos con Rayon y cancelación
├── commands.rs                # Comandos IPC de Tauri 2 (spawn_blocking)
├── error.rs                   # Errores estructurados serializables
├── export_manager.rs          # Exportación ICO/PNG/PNG transparente + historial
├── file_manager.rs            # E/S segura, nombres válidos en Windows, historial JSON
├── icns_reader.rs             # Lector ICNS con prioridad a máxima resolución
├── ico_generator.rs           # Generación y validación ICO multirresolución (PNG)
├── image_processor.rs         # Carga unificada y vistas previas reales
├── lib.rs / main.rs           # Inicialización de Tauri 2 y plugins
├── macosicons_integration.rs  # Cliente opcional API oficial macOSicons
├── models.rs                  # Tipos compartidos Serde
├── resize_engine.rs           # Redimensionamiento alfa-premultiplicado y composición
├── settings_manager.rs        # Persistencia settings.json
└── svg_processor.rs           # Rasterización SVG/SVGZ con resvg 0.51

src/
├── components/                # CanvasStage, IcnsInspectorPanel, WindowsIconSimulator, etc.
├── hooks/                     # useIconWorkspace, useBatchProcessor, useSettings, etc.
├── layouts/                   # AppLayout
├── pages/                     # Home, Converter, Batch, History, Settings
├── services/                  # tauriApi.ts (cliente IPC tipado)
├── styles/                    # index.css (tokens Dark/Light estilo Win 11 / Linear)
├── types/                     # Contratos TypeScript sincronizados con Rust
└── utils/                     # Formateo de pesos, fechas y rutas
```

## Desarrollo local

```bash
npm install
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

## Compilación del instalador de Windows

El proyecto está preparado para generar instaladores autónomos de Windows 10 y Windows 11 (con `embedBootstrapper` de WebView2 en `src-tauri/tauri.conf.json`, sin requerir Rust ni Node.js en el equipo del usuario final):

- **En Windows (nativo — genera `.exe` NSIS y `.msi` WiX)**:
  ```bash
  npm run tauri build -- --bundles nsis,msi
  ```
- **En CI/CD**: se incluye [.github/workflows/build-windows.yml](.github/workflows/build-windows.yml) para compilar automáticamente ambos instaladores en `windows-latest`.
- **Compilación cruzada desde Linux (NSIS `.exe`)**:
  ```bash
  sudo apt-get install -y nsis lld llvm
  rustup target add x86_64-pc-windows-msvc
  cargo install --locked cargo-xwin
  npm run tauri build -- --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
  ```
