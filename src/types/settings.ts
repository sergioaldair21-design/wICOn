import { STANDARD_RESOLUTIONS, type ExportFormat, type FitMode, type ResizeAlgorithm } from './icon';

export type ThemeMode = 'dark' | 'light';

export type NavPage = 'home' | 'converter' | 'batch' | 'history' | 'settings';

export interface HistoryEntry {
  id: string;
  timestamp: string;
  sourceName: string;
  sourcePath: string | null;
  outputPath: string;
  format: ExportFormat;
  resolutions: number[];
  fileSizeBytes: number;
  hasTransparency: boolean;
  algorithm: ResizeAlgorithm;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultOutputDir: string | null;
  defaultResolutions: number[];
  defaultAlgorithm: ResizeAlgorithm;
  defaultFitMode: FitMode;
  encodeAllAsPng: boolean;
  overwriteExistingFiles: boolean;
  macosiconsApiKey: string | null;
  autoCalibrateOnImport: boolean;
  defaultSharpen: number;
  defaultAdaptiveSharpen: boolean;
  defaultEdgeCrispness: number;
  defaultLinearLight: boolean;
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
  settingsSchemaVersion?: number;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultOutputDir: null,
  defaultResolutions: [...STANDARD_RESOLUTIONS],
  defaultAlgorithm: 'lanczos',
  defaultFitMode: 'contain',
  encodeAllAsPng: false,
  overwriteExistingFiles: false,
  macosiconsApiKey: null,
  autoCalibrateOnImport: true,
  defaultSharpen: 0.45,
  defaultAdaptiveSharpen: true,
  defaultEdgeCrispness: 0.25,
  defaultLinearLight: true,
  autoCheckUpdates: true,
  autoInstallUpdates: false,
  settingsSchemaVersion: 2,
};

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
