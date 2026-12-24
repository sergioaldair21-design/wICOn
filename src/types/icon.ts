export const STANDARD_RESOLUTIONS = [16, 20, 24, 32, 40, 48, 60, 64, 72, 96, 128, 256] as const;

export type StandardResolution = (typeof STANDARD_RESOLUTIONS)[number];

export type ResizeAlgorithm = 'lanczos' | 'bicubic' | 'bilinear' | 'nearest';

export type FitMode = 'auto' | 'contain' | 'cover' | 'stretch';

export type BackgroundMode = 'transparent' | 'solidColor';

export type ExportFormat = 'ico' | 'png' | 'pngTransparent';

export type CanvasBackdrop = 'checker-dark' | 'checker-light' | 'win-dark' | 'win-light';

export interface TransformOptions {
  algorithm: ResizeAlgorithm;
  fitMode: FitMode;
  maintainAspectRatio: boolean;
  trimTransparent: boolean;
  scale: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  backgroundMode: BackgroundMode;
  backgroundColor: string;
  cornerRadius: number;
  sharpen: number;
  adaptiveSharpen: boolean;
  edgeCrispness: number;
  linearLight: boolean;
  trimAlphaThreshold: number;
}

export const DEFAULT_TRANSFORM_OPTIONS: TransformOptions = {
  algorithm: 'lanczos',
  fitMode: 'contain',
  maintainAspectRatio: true,
  trimTransparent: false,
  scale: 1.0,
  zoom: 1.0,
  offsetX: 0,
  offsetY: 0,
  backgroundMode: 'transparent',
  backgroundColor: '#0F172A',
  cornerRadius: 0,
  sharpen: 0.45,
  adaptiveSharpen: true,
  edgeCrispness: 0.25,
  linearLight: true,
  trimAlphaThreshold: 16,
};

export interface CalibrationReport {
  recommendedOptions: TransformOptions;
  profileName: string;
  detectedPaddingPct: number;
  sourceSharpnessScore: number;
  calibratedSharpnessScore: number;
  baselineSharpnessScore: number;
  reasons: string[];
}

export interface SourceImageInfo {
  fileName: string;
  filePath: string | null;
  format: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  hasAlpha: boolean;
  isVector: boolean;
  isIcns: boolean;
  activeIcnsIndex: number | null;
}

export interface IcnsEntryInfo {
  index: number;
  osType: string;
  iconTypeName: string;
  width: number;
  height: number;
  screenWidth: number;
  screenHeight: number;
  density: number;
  hasAlpha: boolean;
  isRecommended: boolean;
  thumbnailDataUrl: string;
}

export interface IcnsInspectionResult {
  fileName: string;
  entries: IcnsEntryInfo[];
  recommendedIndex: number;
  warnings: string[];
}

export interface LoadImageResponse {
  sourceInfo: SourceImageInfo;
  icnsInspection: IcnsInspectionResult | null;
  sourcePreviewDataUrl: string;
}

export interface ResolutionPreview {
  size: number;
  dataUrl: string;
  pngBytes: number;
  hasAlpha: boolean;
}

export interface RenderPreviewResult {
  canvasDataUrl: string;
  resolutions: ResolutionPreview[];
  estimatedIcoBytes: number;
  hasTransparency: boolean;
  includedSizes: number[];
  renderTimeMs: number;
}

export interface ExportOptions {
  format: ExportFormat;
  outputPath: string;
  resolutions: number[];
  transform: TransformOptions;
  pngSize: number | null;
}

export interface IcoEntryReport {
  width: number;
  height: number;
  isPng: boolean;
  bitsPerPixel: number;
  byteSize: number;
  hasAlpha: boolean;
}

export interface IcoValidationReport {
  isValid: boolean;
  entryCount: number;
  allPngEncoded: boolean;
  hasTransparency: boolean;
  missingExpectedSizes: number[];
  entries: IcoEntryReport[];
  warnings: string[];
}

export interface ExportResult {
  outputPath: string;
  format: ExportFormat;
  fileSizeBytes: number;
  resolutionCount: number;
  width: number;
  height: number;
  hasTransparency: boolean;
  validation: IcoValidationReport | null;
}
