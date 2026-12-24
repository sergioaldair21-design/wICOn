import { useCallback, useEffect, useRef, useState } from 'react';
import { tauriApi } from '../services/tauriApi';
import {
  DEFAULT_TRANSFORM_OPTIONS,
  STANDARD_RESOLUTIONS,
  type AppSettings,
  type BatchQueueItem,
  type BatchSummary,
  type ExportFormat,
  type TransformOptions,
} from '../types';
import { extractErrorMessage, getFileName, isSupportedFileName } from '../utils/format';

export interface UseBatchProcessorOptions {
  settings: AppSettings;
  settingsLoaded: boolean;
  onComplete?: (summary: BatchSummary) => void;
  onError?: (title: string, detail: string) => void;
}

export function useBatchProcessor({
  settings,
  settingsLoaded,
  onComplete,
  onError,
}: UseBatchProcessorOptions) {
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [outputDir, setOutputDir] = useState<string>(settings.defaultOutputDir ?? '');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('ico');
  const [resolutions, setResolutions] = useState<number[]>(
    settings.defaultResolutions.length > 0
      ? settings.defaultResolutions
      : [...STANDARD_RESOLUTIONS],
  );
  const [transform, setTransform] = useState<TransformOptions>({
    ...DEFAULT_TRANSFORM_OPTIONS,
    algorithm: settings.defaultAlgorithm,
    fitMode: settings.defaultFitMode,
    sharpen: settings.defaultSharpen,
    adaptiveSharpen: settings.defaultAdaptiveSharpen,
    edgeCrispness: settings.defaultEdgeCrispness,
    linearLight: settings.defaultLinearLight,
  });
  const [pngSize, setPngSize] = useState<number>(256);
  const [overwrite, setOverwrite] = useState<boolean>(settings.overwriteExistingFiles);
  const [autoCalibrate, setAutoCalibrate] = useState<boolean>(true);

  const [isRunning, setIsRunning] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [succeededCount, setSucceededCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [summary, setSummary] = useState<BatchSummary | null>(null);
  const syncedSettingsRef = useRef(false);

  useEffect(() => {
    if (!settingsLoaded || syncedSettingsRef.current) return;
    syncedSettingsRef.current = true;
    if (queue.length === 0) {
      setResolutions(
        settings.defaultResolutions.length > 0
          ? settings.defaultResolutions
          : [...STANDARD_RESOLUTIONS],
      );
      setTransform({
        ...DEFAULT_TRANSFORM_OPTIONS,
        algorithm: settings.defaultAlgorithm,
        fitMode: settings.defaultFitMode,
        sharpen: settings.defaultSharpen,
        adaptiveSharpen: settings.defaultAdaptiveSharpen,
        edgeCrispness: settings.defaultEdgeCrispness,
        linearLight: settings.defaultLinearLight,
      });
      setOverwrite(settings.overwriteExistingFiles);
    }
  }, [settingsLoaded, settings, queue.length]);

  useEffect(() => {
    if (!outputDir && settings.defaultOutputDir) {
      setOutputDir(settings.defaultOutputDir);
    }
  }, [settings.defaultOutputDir, outputDir]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    tauriApi
      .listenBatchProgress((event) => {
        setCompletedCount(event.completed);
        setSucceededCount(event.succeeded);
        setFailedCount(event.failed);
        setQueue((prev) =>
          prev.map((item) =>
            item.inputPath === event.item.inputPath
              ? {
                  ...item,
                  status: event.item.status,
                  outputPath: event.item.outputPath,
                  sourceDimensions: event.item.sourceDimensions,
                  resolutionCount: event.item.resolutionCount,
                  fileSizeBytes: event.item.fileSizeBytes,
                  errorMessage: event.item.errorMessage,
                }
              : item,
          ),
        );
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, []);

  const addPaths = useCallback((paths: string[]) => {
    const valid = paths.filter((p) => isSupportedFileName(p));
    if (valid.length === 0) return;
    setSummary(null);
    setQueue((prev) => {
      const existing = new Set(prev.map((q) => q.inputPath));
      const additions: BatchQueueItem[] = valid
        .filter((p) => !existing.has(p))
        .map((p) => ({
          inputPath: p,
          fileName: getFileName(p),
          status: 'pending',
          outputPath: null,
          sourceDimensions: null,
          resolutionCount: 0,
          fileSizeBytes: null,
          errorMessage: null,
        }));
      return [...prev, ...additions];
    });
  }, []);

  const pickFiles = useCallback(async () => {
    try {
      const files = await tauriApi.pickMultipleImageFiles();
      addPaths(files);
    } catch (err) {
      onError?.('Error seleccionando archivos', extractErrorMessage(err));
    }
  }, [addPaths, onError]);

  const pickSourceFolder = useCallback(async () => {
    try {
      const folder = await tauriApi.pickDirectory('Importar carpeta de iconos');
      if (!folder) return;
      const found = await tauriApi.scanFolderImages(folder);
      if (found.length === 0) {
        onError?.(
          'Carpeta sin iconos compatibles',
          'No se encontraron archivos PNG, JPG, WEBP, SVG, ICNS, BMP o TIFF en la carpeta.',
        );
        return;
      }
      addPaths(found);
    } catch (err) {
      onError?.('Error leyendo carpeta', extractErrorMessage(err));
    }
  }, [addPaths, onError]);

  const pickOutputDir = useCallback(async () => {
    try {
      const dir = await tauriApi.pickDirectory('Seleccionar carpeta de salida');
      if (dir) setOutputDir(dir);
    } catch (err) {
      onError?.('Error seleccionando carpeta de destino', extractErrorMessage(err));
    }
  }, [onError]);

  const removeItem = useCallback((inputPath: string) => {
    setQueue((prev) => prev.filter((item) => item.inputPath !== inputPath));
  }, []);

  const clearQueue = useCallback(() => {
    if (isRunning) return;
    setQueue([]);
    setSummary(null);
    setCompletedCount(0);
    setSucceededCount(0);
    setFailedCount(0);
  }, [isRunning]);

  const startBatch = useCallback(async () => {
    if (queue.length === 0) {
      onError?.('Lista vacía', 'Añade al menos un archivo antes de iniciar el lote.');
      return;
    }
    if (!outputDir.trim()) {
      onError?.('Falta carpeta de destino', 'Selecciona una carpeta donde guardar los iconos.');
      return;
    }
    if (exportFormat === 'ico' && resolutions.length === 0) {
      onError?.('Sin resoluciones', 'Selecciona al menos una resolución para el archivo ICO.');
      return;
    }

    setIsRunning(true);
    setSummary(null);
    setCompletedCount(0);
    setSucceededCount(0);
    setFailedCount(0);
    setQueue((prev) =>
      prev.map((item) => ({
        ...item,
        status: 'processing',
        outputPath: null,
        errorMessage: null,
      })),
    );

    try {
      const result = await tauriApi.startBatchConversion({
        inputPaths: queue.map((q) => q.inputPath),
        outputDir: outputDir.trim(),
        exportFormat,
        resolutions,
        transform,
        pngSize: exportFormat === 'ico' ? null : pngSize,
        overwrite,
        autoCalibrate,
      });
      setSummary(result);
      setCompletedCount(result.total);
      setSucceededCount(result.succeeded);
      setFailedCount(result.failed);
      onComplete?.(result);
    } catch (err) {
      onError?.('Error en conversión por lotes', extractErrorMessage(err));
    } finally {
      setIsRunning(false);
    }
  }, [
    queue,
    outputDir,
    exportFormat,
    resolutions,
    transform,
    pngSize,
    overwrite,
    autoCalibrate,
    onComplete,
    onError,
  ]);

  const cancelBatch = useCallback(async () => {
    try {
      await tauriApi.cancelBatchConversion();
    } catch {
      // ignore
    }
  }, []);

  return {
    queue,
    outputDir,
    setOutputDir,
    exportFormat,
    setExportFormat,
    resolutions,
    setResolutions,
    transform,
    setTransform,
    pngSize,
    setPngSize,
    overwrite,
    setOverwrite,
    autoCalibrate,
    setAutoCalibrate,
    isRunning,
    completedCount,
    succeededCount,
    failedCount,
    summary,
    addPaths,
    pickFiles,
    pickSourceFolder,
    pickOutputDir,
    removeItem,
    clearQueue,
    startBatch,
    cancelBatch,
  };
}
