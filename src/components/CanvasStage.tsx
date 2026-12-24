import { useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  Crosshair,
  Eye,
  FolderOpen,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { CanvasBackdrop, SourceImageInfo, TransformOptions } from '../types';
import { formatBytes } from '../utils/format';

interface CanvasStageProps {
  sourceInfo: SourceImageInfo;
  canvasDataUrl: string | null;
  sourcePreviewUrl: string | null;
  transform: TransformOptions;
  onChangeTransform: (updater: (prev: TransformOptions) => TransformOptions) => void;
  onResetTransform: () => void;
  onReplaceFile: () => void;
  onClearFile: () => void;
  onAutoCalibrate: () => void;
  isCalibrating: boolean;
  compareRaw: boolean;
  onToggleCompareRaw: () => void;
  isRendering: boolean;
  renderTimeMs?: number;
}

const BACKDROPS: Array<{ id: CanvasBackdrop; label: string; className: string }> = [
  { id: 'checker-dark', label: 'Oscuro', className: 'checker-dark' },
  { id: 'checker-light', label: 'Claro', className: 'checker-light' },
  { id: 'win-dark', label: 'Win 11 Oscuro', className: 'win-wall-dark' },
  { id: 'win-light', label: 'Win 11 Claro', className: 'win-wall-light' },
];

export function CanvasStage({
  sourceInfo,
  canvasDataUrl,
  sourcePreviewUrl,
  transform,
  onChangeTransform,
  onResetTransform,
  onReplaceFile,
  onClearFile,
  onAutoCalibrate,
  isCalibrating,
  compareRaw,
  onToggleCompareRaw,
  isRendering,
  renderTimeMs,
}: CanvasStageProps) {
  const [backdrop, setBackdrop] = useState<CanvasBackdrop>('checker-dark');
  const [isPanning, setIsPanning] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
    size: number;
  } | null>(null);

  const displayUrl = canvasDataUrl ?? sourcePreviewUrl;
  const activeBackdropClass =
    BACKDROPS.find((b) => b.id === backdrop)?.className ?? 'checker-dark';

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: transform.offsetX,
      originOffsetY: transform.offsetY,
      size: rect.width || 256,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const { startX, startY, originOffsetX, originOffsetY, size } = dragRef.current;
    const dxPct = ((e.clientX - startX) / size) * 100;
    const dyPct = ((e.clientY - startY) / size) * 100;
    const nextX = Math.max(-100, Math.min(100, Math.round((originOffsetX + dxPct) * 2) / 2));
    const nextY = Math.max(-100, Math.min(100, Math.round((originOffsetY + dyPct) * 2) / 2));
    onChangeTransform((prev) => ({
      ...prev,
      offsetX: nextX,
      offsetY: nextY,
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsPanning(false);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    onChangeTransform((prev) => ({
      ...prev,
      zoom: Math.max(0.25, Math.min(4.0, Math.round((prev.zoom + delta) * 100) / 100)),
    }));
  };

  return (
    <div className="studio-card flex flex-col overflow-hidden">
      {/* Stage header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-semibold">{sourceInfo.fileName}</span>
            <span
              className="font-mono-num rounded px-1.5 py-0.5 text-[10.5px] font-medium"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {sourceInfo.format}
            </span>
            {sourceInfo.hasAlpha && (
              <span
                className="rounded px-1.5 py-0.5 text-[10.5px] font-medium"
                style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
              >
                Alfa
              </span>
            )}
          </div>
          <div
            className="font-mono-num mt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Fuente: {sourceInfo.width}×{sourceInfo.height} px · {formatBytes(sourceInfo.fileSizeBytes)}
            {renderTimeMs !== undefined ? ` · Render ${renderTimeMs} ms` : ''}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReplaceFile}
            className="btn-secondary flex items-center gap-1.5 px-2.5 py-1.5 text-[12px]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Cambiar
          </button>
          <button
            type="button"
            onClick={onClearFile}
            className="btn-secondary flex items-center gap-1 px-2 py-1.5 text-[12px]"
            title="Quitar imagen"
            aria-label="Quitar imagen"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main interactive viewport */}
      <div className="relative flex flex-col items-center justify-center px-6 py-7">
        <div
          id="canvas-stage-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`relative flex h-[288px] w-[288px] items-center justify-center overflow-hidden rounded-2xl border transition-shadow ${activeBackdropClass} ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            borderColor: compareRaw ? 'var(--warning)' : 'var(--border-strong)',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.3)',
          }}
          title="Arrastra para mover posición · Usa la rueda del ratón para hacer zoom"
        >
          {/* Subtle crosshair guide when dragging */}
          {isPanning && (
            <>
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-blue-400/40" />
              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-blue-400/40" />
            </>
          )}

          {displayUrl && (
            <img
              src={displayUrl}
              alt="Vista previa procesada del icono"
              draggable={false}
              className="pointer-events-none h-[256px] w-[256px] select-none object-contain"
            />
          )}

          {compareRaw && (
            <div
              className="pointer-events-none absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-md"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.85)',
                color: '#0f172a',
              }}
            >
              Sin mejoras (antes)
            </div>
          )}

          {isRendering && (
            <div
              className="absolute right-2.5 top-2.5 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium backdrop-blur-md"
              style={{
                backgroundColor: 'rgba(11, 13, 17, 0.72)',
                color: '#dbeafe',
                border: '1px solid rgba(59, 130, 246, 0.35)',
              }}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400" />
              Procesando
            </div>
          )}

          <div
            className="font-mono-num pointer-events-none absolute bottom-2 left-2 rounded-md px-2 py-0.5 text-[10px]"
            style={{
              backgroundColor: 'rgba(11, 13, 17, 0.68)',
              color: '#e2e8f0',
            }}
          >
            512×512 HiDPI · X:{transform.offsetX}% Y:{transform.offsetY}% · {Math.round(transform.zoom * 100)}%
          </div>
        </div>

        {/* Backdrop switcher */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
          {BACKDROPS.map((item) => {
            const active = backdrop === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setBackdrop(item.id)}
                className="rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick canvas action bar */}
      <div
        className="flex flex-wrap items-center justify-center gap-1.5 border-t px-4 py-2.5"
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          disabled={isCalibrating}
          onClick={onAutoCalibrate}
          className="btn-primary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <Wand2 className="h-3.5 w-3.5" />
          {isCalibrating ? 'Calibrando…' : 'Autocalibrar'}
        </button>
        <button
          id="btn-compare-raw"
          type="button"
          onClick={onToggleCompareRaw}
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
          style={
            compareRaw
              ? {
                  backgroundColor: 'var(--warning-soft)',
                  borderColor: 'var(--warning)',
                  color: 'var(--warning)',
                }
              : undefined
          }
        >
          <Eye className="h-3.5 w-3.5" />
          {compareRaw ? 'Viendo sin enfoque' : 'Comparar sin enfoque'}
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeTransform((prev) => ({
              ...prev,
              fitMode: 'auto',
              maintainAspectRatio: true,
              trimTransparent: true,
              offsetX: 0,
              offsetY: 0,
              scale: 1,
              zoom: 1,
            }))
          }
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          Auto
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeTransform((prev) => ({
              ...prev,
              fitMode: 'contain',
              maintainAspectRatio: true,
              trimTransparent: false,
            }))
          }
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Ajustar
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeTransform((prev) => ({
              ...prev,
              fitMode: 'cover',
              maintainAspectRatio: true,
              trimTransparent: false,
            }))
          }
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Rellenar
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeTransform((prev) => ({
              ...prev,
              offsetX: 0,
              offsetY: 0,
            }))
          }
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Centrar
        </button>
        <button
          type="button"
          onClick={onResetTransform}
          className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restablecer
        </button>
      </div>
    </div>
  );
}
