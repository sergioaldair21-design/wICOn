import {
  CheckCircle2,
  FolderInput,
  FolderOpen,
  FolderOutput,
  Layers,
  Loader2,
  Play,
  StopCircle,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ResizeControlsPanel } from '../components/ResizeControlsPanel';
import { ResolutionSelector } from '../components/ResolutionSelector';
import { tauriApi } from '../services/tauriApi';
import type {
  BatchQueueItem,
  BatchSummary,
  ExportFormat,
  TransformOptions,
} from '../types';
import { formatBytes } from '../utils/format';

interface BatchPageProps {
  queue: BatchQueueItem[];
  outputDir: string;
  onChangeOutputDir: (dir: string) => void;
  exportFormat: ExportFormat;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  resolutions: number[];
  onChangeResolutions: (next: number[]) => void;
  transform: TransformOptions;
  onChangeTransform: (updater: (prev: TransformOptions) => TransformOptions) => void;
  pngSize: number;
  onChangePngSize: (size: number) => void;
  overwrite: boolean;
  onChangeOverwrite: (val: boolean) => void;
  autoCalibrate: boolean;
  onChangeAutoCalibrate: (val: boolean) => void;
  isRunning: boolean;
  completedCount: number;
  succeededCount: number;
  failedCount: number;
  summary: BatchSummary | null;
  onPickFiles: () => void;
  onPickSourceFolder: () => void;
  onPickOutputDir: () => void;
  onRemoveItem: (path: string) => void;
  onClearQueue: () => void;
  onStartBatch: () => void;
  onCancelBatch: () => void;
}

export function BatchPage({
  queue,
  outputDir,
  onChangeOutputDir,
  exportFormat,
  onChangeExportFormat,
  resolutions,
  onChangeResolutions,
  transform,
  onChangeTransform,
  pngSize,
  onChangePngSize,
  overwrite,
  onChangeOverwrite,
  autoCalibrate,
  onChangeAutoCalibrate,
  isRunning,
  completedCount,
  succeededCount,
  failedCount,
  summary,
  onPickFiles,
  onPickSourceFolder,
  onPickOutputDir,
  onRemoveItem,
  onClearQueue,
  onStartBatch,
  onCancelBatch,
}: BatchPageProps) {
  const total = queue.length;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return (
    <div className="animate-fade-in flex flex-1 flex-col overflow-hidden">
      <header
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight">Conversión por lotes</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Procesamiento paralelo con Rayon · Conserva los nombres originales y detecta errores por archivo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={onPickFiles}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12.5px]"
          >
            <Layers className="h-3.5 w-3.5" />
            Añadir archivos
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={onPickSourceFolder}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12.5px]"
          >
            <FolderInput className="h-3.5 w-3.5" />
            Importar carpeta
          </button>
          {queue.length > 0 && (
            <button
              type="button"
              disabled={isRunning}
              onClick={onClearQueue}
              className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12.5px]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpiar
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Queue & progress */}
          <div className="flex flex-col gap-5 xl:col-span-8">
            {/* Destination & Action bar */}
            <div className="studio-card space-y-4 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1">
                  <label className="block text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Carpeta de destino
                  </label>
                  <input
                    type="text"
                    value={outputDir}
                    onChange={(e) => onChangeOutputDir(e.target.value)}
                    placeholder="Selecciona la carpeta donde se exportarán los iconos…"
                    className="studio-input font-mono-num w-full px-3 py-2 text-[12px]"
                  />
                </div>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onPickOutputDir}
                  className="btn-secondary flex shrink-0 items-center gap-1.5 px-3.5 py-2 text-[12.5px]"
                >
                  <FolderOutput className="h-4 w-4" />
                  Elegir carpeta
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={autoCalibrate}
                      onChange={(e) => onChangeAutoCalibrate(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    Autocalibrar nitidez automáticamente por cada archivo
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={overwrite}
                      onChange={(e) => onChangeOverwrite(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    Sobrescribir archivos existentes en destino
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={onCancelBatch}
                      className="btn-secondary flex items-center gap-2 px-4 py-2 text-[12.5px]"
                      style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                    >
                      <StopCircle className="h-4 w-4" />
                      Cancelar
                    </button>
                  ) : (
                    <button
                      id="btn-batch-start"
                      type="button"
                      disabled={queue.length === 0 || !outputDir.trim()}
                      onClick={onStartBatch}
                      className="btn-primary flex items-center gap-2 px-5 py-2 text-[13px]"
                    >
                      <Play className="h-4 w-4" />
                      Convertir {queue.length > 0 ? `(${queue.length})` : ''}
                    </button>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              {(isRunning || summary || completedCount > 0) && (
                <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium">
                      {isRunning
                        ? 'Procesando lote en paralelo…'
                        : summary?.cancelled
                          ? 'Lote cancelado'
                          : 'Lote finalizado'}
                    </span>
                    <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                      {completedCount}/{total} ({pct}%) · ✓ {succeededCount} · ✕ {failedCount}
                      {summary ? ` · ${summary.elapsedMs} ms` : ''}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-input)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: failedCount > 0 && !isRunning ? 'var(--warning)' : 'var(--accent)',
                      }}
                    />
                  </div>
                  {summary && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => void tauriApi.revealFile(summary.outputDir)}
                        className="btn-secondary flex items-center gap-1.5 px-3 py-1 text-[11.5px]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Abrir carpeta de salida
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Queue list */}
            <div className="studio-card overflow-hidden">
              <div
                className="flex items-center justify-between border-b px-4 py-2.5 text-[12.5px] font-semibold"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span>Cola de archivos ({queue.length})</span>
                <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                  Arrastra archivos aquí o usa los botones superiores
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                  <Layers className="h-8 w-8" style={{ color: 'var(--text-muted)' }} />
                  <div className="text-[14px] font-medium">Sin archivos en la cola</div>
                  <p className="max-w-sm text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Importa archivos ICNS, PNG, SVG, WEBP, JPG, BMP o TIFF. Los archivos .icns
                    utilizarán automáticamente su capa de mayor resolución.
                  </p>
                </div>
              ) : (
                <div className="max-h-[440px] divide-y overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
                  {queue.map((item) => (
                    <div
                      key={item.inputPath}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {item.status === 'completed' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success)' }} />
                        ) : item.status === 'failed' ? (
                          <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--danger)' }} />
                        ) : item.status === 'processing' ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: 'var(--border-strong)' }}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-medium">{item.fileName}</div>
                          {item.errorMessage ? (
                            <div className="truncate text-[11px]" style={{ color: 'var(--danger)' }}>
                              {item.errorMessage}
                            </div>
                          ) : (
                            <div className="truncate font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                              {item.status === 'completed' && item.sourceDimensions
                                ? `${item.sourceDimensions[0]}×${item.sourceDimensions[1]} → ${item.resolutionCount} capas · ${formatBytes(item.fileSizeBytes ?? 0)}`
                                : item.inputPath}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={item.status} />
                        {!isRunning && (
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.inputPath)}
                            className="rounded p-1 transition-colors hover:bg-white/10"
                            style={{ color: 'var(--text-muted)' }}
                            aria-label={`Quitar ${item.fileName}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ResolutionSelector selected={resolutions} onChange={onChangeResolutions} />
          </div>

          {/* Batch settings column */}
          <div className="flex flex-col gap-5 xl:col-span-4">
            <div className="studio-card space-y-3 p-4">
              <h3 className="text-[13px] font-semibold">Formato de salida</h3>
              <select
                value={exportFormat}
                onChange={(e) => onChangeExportFormat(e.target.value as ExportFormat)}
                className="studio-input w-full px-3 py-2 text-[12.5px]"
              >
                <option value="ico">ICO multirresolución (PNG interno)</option>
                <option value="png">PNG</option>
                <option value="pngTransparent">PNG con transparencia</option>
              </select>

              {exportFormat !== 'ico' && (
                <div className="space-y-1">
                  <label className="block text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    Tamaño PNG
                  </label>
                  <select
                    value={pngSize}
                    onChange={(e) => onChangePngSize(Number(e.target.value))}
                    className="studio-input font-mono-num w-full px-3 py-2 text-[12px]"
                  >
                    {[16, 24, 32, 48, 64, 72, 96, 128, 256, 512, 1024].map((s) => (
                      <option key={s} value={s}>
                        {s} × {s} px
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <ResizeControlsPanel
              transform={transform}
              onChange={onChangeTransform}
              compact
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: BatchQueueItem['status'] }) {
  const styles =
    status === 'completed'
      ? { bg: 'var(--success-soft)', color: 'var(--success)', label: 'Completado' }
      : status === 'failed'
        ? { bg: 'var(--danger-soft)', color: 'var(--danger)', label: 'Error' }
        : status === 'processing'
          ? { bg: 'var(--accent-soft)', color: 'var(--accent)', label: 'Procesando' }
          : status === 'cancelled'
            ? { bg: 'var(--warning-soft)', color: 'var(--warning)', label: 'Cancelado' }
            : { bg: 'var(--bg-input)', color: 'var(--text-muted)', label: 'Pendiente' };

  return (
    <span
      className="rounded-md px-2 py-0.5 text-[10.5px] font-medium"
      style={{ backgroundColor: styles.bg, color: styles.color }}
    >
      {styles.label}
    </span>
  );
}
