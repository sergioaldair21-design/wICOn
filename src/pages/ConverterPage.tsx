import { useEffect } from 'react';
import { CanvasStage } from '../components/CanvasStage';
import { DropZone } from '../components/DropZone';
import { ExportPanel } from '../components/ExportPanel';
import { IcnsInspectorPanel } from '../components/IcnsInspectorPanel';
import { ResizeControlsPanel } from '../components/ResizeControlsPanel';
import { ResolutionSelector } from '../components/ResolutionSelector';
import { WindowsIconSimulator } from '../components/WindowsIconSimulator';
import type {
  CalibrationReport,
  ExportFormat,
  ExportResult,
  IcnsInspectionResult,
  RenderPreviewResult,
  SourceImageInfo,
  TransformOptions,
} from '../types';

interface ConverterPageProps {
  sourceInfo: SourceImageInfo | null;
  icnsInspection: IcnsInspectionResult | null;
  sourcePreviewUrl: string | null;
  preview: RenderPreviewResult | null;
  calibrationReport: CalibrationReport | null;
  isCalibrating: boolean;
  compareRaw: boolean;
  onToggleCompareRaw: () => void;
  onAutoCalibrate: () => void;
  transform: TransformOptions;
  onChangeTransform: (updater: (prev: TransformOptions) => TransformOptions) => void;
  onResetTransform: () => void;
  selectedResolutions: number[];
  onChangeResolutions: (next: number[]) => void;
  exportFormat: ExportFormat;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  pngExportSize: number;
  onChangePngExportSize: (size: number) => void;
  isLoadingSource: boolean;
  isRendering: boolean;
  isExporting: boolean;
  lastExport: ExportResult | null;
  onPickFile: () => void;
  onLoadBytes: (fileName: string, bytes: Uint8Array) => void;
  onSelectIcnsEntry: (index: number) => void;
  onClearFile: () => void;
  onExport: () => void;
  onOpenMacOsIcons: () => void;
}

export function ConverterPage({
  sourceInfo,
  icnsInspection,
  sourcePreviewUrl,
  preview,
  calibrationReport,
  isCalibrating,
  compareRaw,
  onToggleCompareRaw,
  onAutoCalibrate,
  transform,
  onChangeTransform,
  onResetTransform,
  selectedResolutions,
  onChangeResolutions,
  exportFormat,
  onChangeExportFormat,
  pngExportSize,
  onChangePngExportSize,
  isLoadingSource,
  isRendering,
  isExporting,
  lastExport,
  onPickFile,
  onLoadBytes,
  onSelectIcnsEntry,
  onClearFile,
  onExport,
  onOpenMacOsIcons,
}: ConverterPageProps) {
  // Support Ctrl+V image pasting directly from the clipboard.
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const buf = await blob.arrayBuffer();
          const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          onLoadBytes(`portapapeles.${ext}`, new Uint8Array(buf));
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onLoadBytes]);

  return (
    <div className="animate-fade-in flex flex-1 flex-col overflow-hidden">
      {/* Page header */}
      <header
        className="flex shrink-0 items-center justify-between border-b px-6 py-3.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight">Convertir icono</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Edición en tiempo real, inspección ICNS y simulación de resoluciones Windows 10/11
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {!sourceInfo ? (
          <div className="mx-auto flex h-full max-w-2xl items-center justify-center py-8">
            <div className="w-full">
              <DropZone
                onPickFile={onPickFile}
                onFileBytesDropped={onLoadBytes}
                onOpenMacOsIcons={onOpenMacOsIcons}
                isLoading={isLoadingSource}
              />
            </div>
          </div>
        ) : (
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left / main preview & simulator column */}
            <div className="flex flex-col gap-5 xl:col-span-8">
              <CanvasStage
                sourceInfo={sourceInfo}
                canvasDataUrl={preview?.canvasDataUrl ?? null}
                sourcePreviewUrl={sourcePreviewUrl}
                transform={transform}
                onChangeTransform={onChangeTransform}
                onResetTransform={onResetTransform}
                onReplaceFile={onPickFile}
                onClearFile={onClearFile}
                onAutoCalibrate={onAutoCalibrate}
                isCalibrating={isCalibrating}
                compareRaw={compareRaw}
                onToggleCompareRaw={onToggleCompareRaw}
                isRendering={isRendering}
                renderTimeMs={preview?.renderTimeMs}
              />

              {icnsInspection && (
                <IcnsInspectorPanel
                  inspection={icnsInspection}
                  activeIndex={sourceInfo.activeIcnsIndex ?? icnsInspection.recommendedIndex}
                  onSelectEntry={onSelectIcnsEntry}
                  disabled={isLoadingSource}
                />
              )}

              <ResolutionSelector
                selected={selectedResolutions}
                onChange={onChangeResolutions}
              />

              <WindowsIconSimulator
                resolutions={preview?.resolutions ?? []}
                defaultIconName={sourceInfo.fileName}
              />
            </div>

            {/* Right controls & export column */}
            <div className="flex flex-col gap-5 xl:col-span-4">
              <ResizeControlsPanel
                transform={transform}
                onChange={onChangeTransform}
                onAutoCalibrate={onAutoCalibrate}
                isCalibrating={isCalibrating}
                calibrationReport={calibrationReport}
              />

              <ExportPanel
                sourceInfo={sourceInfo}
                preview={preview}
                exportFormat={exportFormat}
                onChangeFormat={onChangeExportFormat}
                selectedResolutions={selectedResolutions}
                pngSize={pngExportSize}
                onChangePngSize={onChangePngExportSize}
                isExporting={isExporting}
                lastExport={lastExport}
                onExport={onExport}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
