import type { ExportFormat, TransformOptions } from './icon';

export type BatchItemStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface BatchQueueItem {
  inputPath: string;
  fileName: string;
  status: BatchItemStatus;
  outputPath: string | null;
  sourceDimensions: [number, number] | null;
  resolutionCount: number;
  fileSizeBytes: number | null;
  errorMessage: string | null;
}

export interface BatchJobConfig {
  inputPaths: string[];
  outputDir: string;
  exportFormat: ExportFormat;
  resolutions: number[];
  transform: TransformOptions;
  pngSize: number | null;
  overwrite: boolean;
  autoCalibrate: boolean;
}

export interface BatchItemResult {
  inputPath: string;
  fileName: string;
  outputPath: string | null;
  status: BatchItemStatus;
  sourceDimensions: [number, number] | null;
  resolutionCount: number;
  fileSizeBytes: number | null;
  errorMessage: string | null;
}

export interface BatchProgressEvent {
  jobId: string;
  completed: number;
  total: number;
  succeeded: number;
  failed: number;
  item: BatchItemResult;
}

export interface BatchSummary {
  jobId: string;
  outputDir: string;
  total: number;
  succeeded: number;
  failed: number;
  cancelled: boolean;
  elapsedMs: number;
  items: BatchItemResult[];
}
