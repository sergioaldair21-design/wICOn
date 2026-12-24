import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import type {
  AppSettings,
  BatchJobConfig,
  BatchProgressEvent,
  BatchSummary,
  CalibrationReport,
  ExportFormat,
  ExportOptions,
  ExportResult,
  HistoryEntry,
  IcoValidationReport,
  LoadImageResponse,
  MacOsIconsCapabilityStatus,
  MacOsIconsSearchResult,
  RenderPreviewResult,
  SourceImageInfo,
  TransformOptions,
} from '../types';
import { SUPPORTED_EXTENSIONS } from '../utils/format';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function assertTauri(): void {
  if (!isTauriRuntime()) {
    throw new Error(
      'Esta operación requiere el motor nativo de escritorio (Rust / Tauri 2). Ejecuta la aplicación con Tauri para procesar archivos localmente.',
    );
  }
}

export const tauriApi = {
  // Dialogs
  async pickSingleImageFile(): Promise<string | null> {
    assertTauri();
    const selected = await open({
      multiple: false,
      directory: false,
      title: 'Seleccionar imagen o archivo ICNS',
      filters: [
        {
          name: 'Imágenes e iconos compatibles',
          extensions: SUPPORTED_EXTENSIONS,
        },
        { name: 'Iconos de macOS (ICNS)', extensions: ['icns'] },
        { name: 'Vectorial (SVG)', extensions: ['svg', 'svgz'] },
        { name: 'PNG / WebP / JPEG / BMP / TIFF', extensions: ['png', 'webp', 'jpg', 'jpeg', 'bmp', 'tif', 'tiff'] },
      ],
    });
    return typeof selected === 'string' ? selected : null;
  },

  async pickMultipleImageFiles(): Promise<string[]> {
    assertTauri();
    const selected = await open({
      multiple: true,
      directory: false,
      title: 'Añadir imágenes o archivos ICNS al lote',
      filters: [
        {
          name: 'Imágenes e iconos compatibles',
          extensions: SUPPORTED_EXTENSIONS,
        },
      ],
    });
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  },

  async pickDirectory(title = 'Seleccionar carpeta de destino'): Promise<string | null> {
    assertTauri();
    const selected = await open({
      directory: true,
      multiple: false,
      title,
    });
    return typeof selected === 'string' ? selected : null;
  },

  async pickSavePath(defaultName: string, format: ExportFormat): Promise<string | null> {
    assertTauri();
    const ext = format === 'ico' ? 'ico' : 'png';
    const filterName = format === 'ico' ? 'Icono de Windows (ICO)' : 'Imagen PNG';
    const selected = await save({
      title: format === 'ico' ? 'Exportar ICO multirresolución' : 'Exportar imagen PNG',
      defaultPath: defaultName.endsWith(`.${ext}`) ? defaultName : `${defaultName}.${ext}`,
      filters: [{ name: filterName, extensions: [ext] }],
    });
    return selected;
  },

  // Image loading & ICNS inspection
  async loadImageFromPath(path: string): Promise<LoadImageResponse> {
    assertTauri();
    return invoke<LoadImageResponse>('load_image_from_path', { path });
  },

  async loadImageFromBytes(fileName: string, bytes: Uint8Array): Promise<LoadImageResponse> {
    assertTauri();
    return invoke<LoadImageResponse>('load_image_from_bytes', {
      fileName,
      bytes: Array.from(bytes),
    });
  },

  async selectIcnsSource(index: number): Promise<[SourceImageInfo, string]> {
    assertTauri();
    return invoke<[SourceImageInfo, string]>('select_icns_source', { index });
  },

  async clearActiveImage(): Promise<void> {
    assertTauri();
    return invoke('clear_active_image');
  },

  // Preview & Export
  async renderPreview(options: TransformOptions, resolutions: number[]): Promise<RenderPreviewResult> {
    assertTauri();
    return invoke<RenderPreviewResult>('render_preview', { options, resolutions });
  },

  async autoCalibrateIcon(current: TransformOptions): Promise<CalibrationReport> {
    assertTauri();
    return invoke<CalibrationReport>('auto_calibrate_icon', { current });
  },

  async exportIcon(options: ExportOptions): Promise<ExportResult> {
    assertTauri();
    return invoke<ExportResult>('export_icon', { options });
  },

  async validateIcoFile(path: string, expectedSizes?: number[]): Promise<IcoValidationReport> {
    assertTauri();
    return invoke<IcoValidationReport>('validate_ico_file', {
      path,
      expectedSizes: expectedSizes ?? null,
    });
  },

  async refreshWindowsIconCache(): Promise<string> {
    assertTauri();
    return invoke<string>('refresh_windows_icon_cache');
  },

  // Batch processing
  async scanFolderImages(folderPath: string): Promise<string[]> {
    assertTauri();
    return invoke<string[]>('scan_folder_images', { folderPath });
  },

  async startBatchConversion(config: BatchJobConfig): Promise<BatchSummary> {
    assertTauri();
    return invoke<BatchSummary>('start_batch_conversion', { config });
  },

  async cancelBatchConversion(): Promise<void> {
    assertTauri();
    return invoke('cancel_batch_conversion');
  },

  async listenBatchProgress(handler: (event: BatchProgressEvent) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      return () => {};
    }
    return listen<BatchProgressEvent>('batch-progress', (ev) => handler(ev.payload));
  },

  // History
  async getHistory(): Promise<HistoryEntry[]> {
    if (!isTauriRuntime()) return [];
    return invoke<HistoryEntry[]>('get_history');
  },

  async removeHistoryItem(id: string): Promise<HistoryEntry[]> {
    assertTauri();
    return invoke<HistoryEntry[]>('remove_history_item', { id });
  },

  async clearAllHistory(): Promise<void> {
    assertTauri();
    return invoke('clear_all_history');
  },

  // Settings
  async getSettings(): Promise<AppSettings | null> {
    if (!isTauriRuntime()) return null;
    return invoke<AppSettings>('get_settings');
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    assertTauri();
    return invoke<AppSettings>('update_settings', { settings });
  },

  // macOSicons official API
  async getMacOsIconsStatus(): Promise<MacOsIconsCapabilityStatus> {
    if (!isTauriRuntime()) {
      return {
        hasOfficialApi: true,
        apiKeyConfigured: false,
        endpoint: 'https://api.macosicons.com/api/v1/search',
        developersUrl: 'https://macosicons.com/developers',
        browseUrl: 'https://macosicons.com/',
        offlineCapable: true,
        summary:
          'macOSicons.com ofrece una API REST oficial documentada (POST /api/v1/search) autenticada con clave personal x-api-key. La importación manual de archivos .icns funciona completamente sin conexión.',
        freeTierNote:
          'Plan gratuito oficial en macosicons.com/developers: 50 solicitudes/mes (sin credenciales de Apple).',
      };
    }
    return invoke<MacOsIconsCapabilityStatus>('get_macosicons_status');
  },

  async searchMacOsIcons(query: string, limit = 18, page = 1): Promise<MacOsIconsSearchResult> {
    assertTauri();
    return invoke<MacOsIconsSearchResult>('search_macosicons', { query, limit, page });
  },

  async downloadMacOsIconAndLoad(url: string, appName: string): Promise<LoadImageResponse> {
    assertTauri();
    return invoke<LoadImageResponse>('download_macosicon_and_load', { url, appName });
  },

  // System shell / opener
  async openExternalUrl(url: string): Promise<void> {
    if (isTauriRuntime()) {
      await openUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  },

  async revealFile(path: string): Promise<void> {
    assertTauri();
    await revealItemInDir(path);
  },
};
