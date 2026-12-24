import { useCallback, useEffect, useRef, useState } from 'react';
import { tauriApi } from '../services/tauriApi';
import {
  DEFAULT_TRANSFORM_OPTIONS,
  STANDARD_RESOLUTIONS,
  type AppSettings,
  type CalibrationReport,
  type ExportFormat,
  type ExportResult,
  type IcnsInspectionResult,
  type LoadImageResponse,
  type RenderPreviewResult,
  type SourceImageInfo,
  type TransformOptions,
} from '../types';
import { extractErrorMessage, getFileStem } from '../utils/format';

export interface UseIconWorkspaceOptions {
  settings: AppSettings;
  settingsLoaded: boolean;
  onExportSuccess?: (result: ExportResult) => void;
  onError?: (title: string, detail: string) => void;
  onInfo?: (title: string, detail?: string) => void;
}

function buildDefaultTransform(settings: AppSettings): TransformOptions {
  return {
    ...DEFAULT_TRANSFORM_OPTIONS,
    algorithm: settings.defaultAlgorithm,
    fitMode: settings.defaultFitMode,
    sharpen: settings.defaultSharpen,
    adaptiveSharpen: settings.defaultAdaptiveSharpen,
    edgeCrispness: settings.defaultEdgeCrispness,
    linearLight: settings.defaultLinearLight,
  };
}

export function useIconWorkspace({
  settings,
  settingsLoaded,
  onExportSuccess,
  onError,
  onInfo,
}: UseIconWorkspaceOptions) {
  const [sourceInfo, setSourceInfo] = useState<SourceImageInfo | null>(null);
  const [icnsInspection, setIcnsInspection] = useState<IcnsInspectionResult | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<RenderPreviewResult | null>(null);
  const [calibrationReport, setCalibrationReport] = useState<CalibrationReport | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [compareRaw, setCompareRaw] = useState(false);

  const [transform, setTransform] = useState<TransformOptions>(() =>
    buildDefaultTransform(settings),
  );
  const [selectedResolutions, setSelectedResolutions] = useState<number[]>(
    settings.defaultResolutions.length > 0
      ? settings.defaultResolutions
      : [...STANDARD_RESOLUTIONS],
  );
  const [exportFormat, setExportFormat] = useState<ExportFormat>('ico');
  const [pngExportSize, setPngExportSize] = useState<number>(256);

  const [isLoadingSource, setIsLoadingSource] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);

  const renderSeqRef = useRef(0);
  const calibrateSeqRef = useRef(0);
  const debounceRef = useRef<number | null>(null);
  const transformRef = useRef(transform);
  const syncedSettingsRef = useRef(false);
  transformRef.current = transform;

  useEffect(() => {
    if (!settingsLoaded || syncedSettingsRef.current) return;
    syncedSettingsRef.current = true;
    if (sourceInfo === null) {
      setSelectedResolutions(
        settings.defaultResolutions.length > 0
          ? settings.defaultResolutions
          : [...STANDARD_RESOLUTIONS],
      );
      setTransform(buildDefaultTransform(settings));
    }
  }, [settingsLoaded, settings, sourceInfo]);

  const runAutoCalibrate = useCallback(
    async (baseTransform?: TransformOptions, silent = false): Promise<CalibrationReport | null> => {
      const seq = ++calibrateSeqRef.current;
      setIsCalibrating(true);
      try {
        const input = baseTransform ?? transformRef.current;
        const report = await tauriApi.autoCalibrateIcon(input);
        if (seq !== calibrateSeqRef.current) return null;
        setCalibrationReport(report);
        setTransform(report.recommendedOptions);
        setCompareRaw(false);
        if (!silent) {
          onInfo?.(
            `Autocalibrado: ${report.profileName}`,
            `Nitidez (32 px): ${report.baselineSharpnessScore} → ${report.calibratedSharpnessScore}`,
          );
        }
        return report;
      } catch (err) {
        if (!silent && seq === calibrateSeqRef.current) {
          onError?.('Error en autocalibrador', extractErrorMessage(err));
        }
        return null;
      } finally {
        if (seq === calibrateSeqRef.current) {
          setIsCalibrating(false);
        }
      }
    },
    [onError, onInfo],
  );

  const applyLoadedResponse = useCallback(
    (response: LoadImageResponse) => {
      setSourceInfo(response.sourceInfo);
      setIcnsInspection(response.icnsInspection);
      setSourcePreviewUrl(response.sourcePreviewDataUrl);
      setLastExport(null);
      setCompareRaw(false);
      setCalibrationReport(null);
      const resetBase: TransformOptions = {
        ...transformRef.current,
        offsetX: 0,
        offsetY: 0,
        scale: 1.0,
        zoom: 1.0,
      };
      setTransform(resetBase);
      if (response.icnsInspection && response.icnsInspection.entries.length > 0) {
        const best = response.icnsInspection.entries[response.icnsInspection.recommendedIndex];
        onInfo?.(
          `ICNS cargado (${response.icnsInspection.entries.length} capas detectadas)`,
          `Se seleccionó automáticamente la mejor fuente: ${best.width}×${best.height} (${best.osType}).`,
        );
      }
      if (settings.autoCalibrateOnImport) {
        void runAutoCalibrate(resetBase, true);
      }
    },
    [onInfo, settings.autoCalibrateOnImport, runAutoCalibrate],
  );

  // Trigger debounced Rust preview rendering whenever source, transform, compare mode, or resolutions change.
  useEffect(() => {
    if (!sourceInfo || selectedResolutions.length === 0) {
      if (!sourceInfo) setPreview(null);
      return;
    }

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    const effectiveTransform: TransformOptions = compareRaw
      ? {
          ...transform,
          sharpen: 0,
          edgeCrispness: 0,
          linearLight: false,
        }
      : transform;

    const seq = ++renderSeqRef.current;
    debounceRef.current = window.setTimeout(async () => {
      setIsRendering(true);
      try {
        const rendered = await tauriApi.renderPreview(effectiveTransform, selectedResolutions);
        if (seq === renderSeqRef.current) {
          setPreview(rendered);
        }
      } catch (err) {
        if (seq === renderSeqRef.current) {
          onError?.('Error al generar vista previa', extractErrorMessage(err));
        }
      } finally {
        if (seq === renderSeqRef.current) {
          setIsRendering(false);
        }
      }
    }, 55);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [sourceInfo, transform, compareRaw, selectedResolutions, settings.encodeAllAsPng, onError]);

  const loadFromPath = useCallback(
    async (path: string): Promise<boolean> => {
      setIsLoadingSource(true);
      try {
        const response = await tauriApi.loadImageFromPath(path);
        applyLoadedResponse(response);
        return true;
      } catch (err) {
        onError?.('No se pudo abrir la imagen', extractErrorMessage(err));
        return false;
      } finally {
        setIsLoadingSource(false);
      }
    },
    [applyLoadedResponse, onError],
  );

  const loadFromFileDialog = useCallback(async (): Promise<boolean> => {
    try {
      const selected = await tauriApi.pickSingleImageFile();
      if (!selected) return false;
      return await loadFromPath(selected);
    } catch (err) {
      onError?.('Error abriendo selector de archivos', extractErrorMessage(err));
      return false;
    }
  }, [loadFromPath, onError]);

  const loadFromBytes = useCallback(
    async (fileName: string, bytes: Uint8Array): Promise<boolean> => {
      setIsLoadingSource(true);
      try {
        const response = await tauriApi.loadImageFromBytes(fileName, bytes);
        applyLoadedResponse(response);
        return true;
      } catch (err) {
        onError?.('No se pudo leer el archivo', extractErrorMessage(err));
        return false;
      } finally {
        setIsLoadingSource(false);
      }
    },
    [applyLoadedResponse, onError],
  );

  const selectIcnsEntry = useCallback(
    async (index: number) => {
      if (!sourceInfo?.isIcns) return;
      setIsLoadingSource(true);
      try {
        const [updatedInfo, previewUrl] = await tauriApi.selectIcnsSource(index);
        setSourceInfo(updatedInfo);
        setSourcePreviewUrl(previewUrl);
        setLastExport(null);
        setCalibrationReport(null);
        setCompareRaw(false);
        if (settings.autoCalibrateOnImport) {
          void runAutoCalibrate(transformRef.current, true);
        }
      } catch (err) {
        onError?.('Error seleccionando capa ICNS', extractErrorMessage(err));
      } finally {
        setIsLoadingSource(false);
      }
    },
    [sourceInfo?.isIcns, settings.autoCalibrateOnImport, runAutoCalibrate, onError],
  );

  const clearSource = useCallback(async () => {
    try {
      await tauriApi.clearActiveImage();
    } catch {
      // ignore if outside Tauri
    }
    setSourceInfo(null);
    setIcnsInspection(null);
    setSourcePreviewUrl(null);
    setPreview(null);
    setLastExport(null);
    setCalibrationReport(null);
    setCompareRaw(false);
  }, []);

  const resetTransform = useCallback(() => {
    setCompareRaw(false);
    setCalibrationReport(null);
    setTransform(buildDefaultTransform(settings));
  }, [settings]);

  const toggleResolution = useCallback((size: number) => {
    setSelectedResolutions((prev) => {
      if (prev.includes(size)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== size);
      }
      return [...prev, size].sort((a, b) => a - b);
    });
  }, []);

  const exportCurrent = useCallback(
    async (customPath?: string): Promise<ExportResult | null> => {
      if (!sourceInfo) return null;
      if (exportFormat === 'ico' && selectedResolutions.length === 0) {
        onError?.('Exportación inválida', 'Selecciona al menos una resolución para el ICO.');
        return null;
      }

      const stem = getFileStem(sourceInfo.fileName);
      const ext = exportFormat === 'ico' ? 'ico' : 'png';
      const defaultName =
        exportFormat === 'pngTransparent' ? `${stem}-transparente.${ext}` : `${stem}.${ext}`;

      try {
        const targetPath =
          customPath ?? (await tauriApi.pickSavePath(defaultName, exportFormat));
        if (!targetPath) return null;

        setIsExporting(true);
        const result = await tauriApi.exportIcon({
          format: exportFormat,
          outputPath: targetPath,
          resolutions: selectedResolutions,
          transform,
          pngSize: exportFormat === 'ico' ? null : pngExportSize,
        });
        setLastExport(result);
        onExportSuccess?.(result);
        return result;
      } catch (err) {
        onError?.('Error al exportar icono', extractErrorMessage(err));
        return null;
      } finally {
        setIsExporting(false);
      }
    },
    [
      sourceInfo,
      exportFormat,
      selectedResolutions,
      transform,
      pngExportSize,
      onExportSuccess,
      onError,
    ],
  );

  return {
    sourceInfo,
    icnsInspection,
    sourcePreviewUrl,
    preview,
    calibrationReport,
    isCalibrating,
    compareRaw,
    setCompareRaw,
    transform,
    setTransform,
    selectedResolutions,
    setSelectedResolutions,
    toggleResolution,
    exportFormat,
    setExportFormat,
    pngExportSize,
    setPngExportSize,
    isLoadingSource,
    isRendering,
    isExporting,
    lastExport,
    loadFromPath,
    loadFromFileDialog,
    loadFromBytes,
    applyLoadedResponse,
    selectIcnsEntry,
    runAutoCalibrate,
    clearSource,
    resetTransform,
    exportCurrent,
  };
}
