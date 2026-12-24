import { SlidersHorizontal, Wand2 } from 'lucide-react';
import type { CalibrationReport, FitMode, ResizeAlgorithm, TransformOptions } from '../types';

interface ResizeControlsPanelProps {
  transform: TransformOptions;
  onChange: (updater: (prev: TransformOptions) => TransformOptions) => void;
  compact?: boolean;
  onAutoCalibrate?: () => void;
  isCalibrating?: boolean;
  calibrationReport?: CalibrationReport | null;
}

const ALGORITHMS: Array<{ id: ResizeAlgorithm; label: string; hint: string }> = [
  { id: 'lanczos', label: 'Lanczos', hint: 'Máxima nitidez para iconos' },
  { id: 'bicubic', label: 'Bicubic', hint: 'Suave y equilibrado' },
  { id: 'bilinear', label: 'Bilinear', hint: 'Rápido para degradados' },
  { id: 'nearest', label: 'Nearest Neighbor', hint: 'Pixel art nítido' },
];

const FIT_MODES: Array<{ id: FitMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'contain', label: 'Ajustar al lienzo' },
  { id: 'cover', label: 'Rellenar lienzo' },
  { id: 'stretch', label: 'Estirar' },
];

const COLOR_SWATCHES = ['#0F172A', '#1E293B', '#FFFFFF', '#000000', '#2563EB', '#0EA5E9', '#10B981', '#F59E0B'];

export function ResizeControlsPanel({
  transform,
  onChange,
  compact = false,
  onAutoCalibrate,
  isCalibrating = false,
  calibrationReport = null,
}: ResizeControlsPanelProps) {
  const scoreDelta =
    calibrationReport !== null
      ? calibrationReport.calibratedSharpnessScore - calibrationReport.baselineSharpnessScore
      : 0;

  return (
    <div className="studio-card flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="h-4 w-4" style={{ color: 'var(--accent)' }} />
        <h3 className="text-[13px] font-semibold">Motor de redimensionamiento</h3>
      </div>

      {/* Auto-Calibrator card */}
      {onAutoCalibrate && (
        <div
          className="space-y-2.5 rounded-xl border p-3"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: calibrationReport ? 'var(--border-accent)' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[12px] font-semibold">Autocalibrador de nitidez</div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Ajusta enfoque, bordes, luz lineal y margen macOS según la imagen.
              </div>
            </div>
            <button
              id="btn-auto-calibrate"
              type="button"
              disabled={isCalibrating}
              onClick={onAutoCalibrate}
              className="btn-primary flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[11.5px]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {isCalibrating ? 'Calibrando…' : 'Autocalibrar'}
            </button>
          </div>

          {calibrationReport && (
            <div
              className="space-y-1.5 border-t pt-2.5 text-[11px]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className="rounded px-1.5 py-0.5 font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {calibrationReport.profileName}
                </span>
                <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                  Nitidez 32 px: {calibrationReport.baselineSharpnessScore} →{' '}
                  <strong style={{ color: scoreDelta >= 0 ? 'var(--success)' : 'var(--text-primary)' }}>
                    {calibrationReport.calibratedSharpnessScore}
                  </strong>
                  {scoreDelta > 0 ? ` (+${scoreDelta})` : ''}
                </span>
              </div>
              {calibrationReport.detectedPaddingPct > 0 && (
                <div className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  Margen detectado: {calibrationReport.detectedPaddingPct.toFixed(1)} % · Fuente:{' '}
                  {calibrationReport.sourceSharpnessScore}/100
                </div>
              )}
              <ul className="list-disc space-y-0.5 pl-4 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                {calibrationReport.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Algorithm selector */}
      <div className="space-y-1.5">
        <label className="block text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          Algoritmo de interpolación
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {ALGORITHMS.map((alg) => {
            const active = transform.algorithm === alg.id;
            return (
              <button
                key={alg.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, algorithm: alg.id }))}
                className="rounded-lg border px-2.5 py-2 text-left transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
                }}
              >
                <div
                  className="text-[12px] font-medium"
                  style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  {alg.label}
                </div>
                {!compact && (
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {alg.hint}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fit mode */}
      <div className="space-y-1.5">
        <label className="block text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          Modo de ajuste
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {FIT_MODES.map((mode) => {
            const active = transform.fitMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    fitMode: mode.id,
                    maintainAspectRatio: mode.id === 'stretch' ? false : prev.maintainAspectRatio,
                    trimTransparent: mode.id === 'auto' ? true : prev.trimTransparent,
                  }))
                }
                className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Aspect ratio & Trim toggles */}
      <div className="space-y-2">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-[12px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
          <span>Mantener proporciones</span>
          <input
            type="checkbox"
            checked={transform.maintainAspectRatio}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                maintainAspectRatio: e.target.checked,
                fitMode: e.target.checked && prev.fitMode === 'stretch' ? 'contain' : prev.fitMode,
              }))
            }
            className="h-4 w-4 accent-blue-500"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-[12px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
          <span>Recortar bordes transparentes</span>
          <input
            type="checkbox"
            checked={transform.trimTransparent}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                trimTransparent: e.target.checked,
              }))
            }
            className="h-4 w-4 accent-blue-500"
          />
        </label>
        {(transform.trimTransparent || transform.fitMode === 'auto') && (
          <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
            <SliderField
              label="Umbral alfa de recorte"
              valueLabel={`${transform.trimAlphaThreshold}`}
              min={1}
              max={48}
              step={1}
              value={transform.trimAlphaThreshold}
              onChange={(v) =>
                onChange((prev) => ({ ...prev, trimAlphaThreshold: Math.round(v) }))
              }
            />
            <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Elimina márgenes de sombra macOS
            </div>
          </div>
        )}
      </div>

      {/* Sharpness & Precision section */}
      <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          Nitidez y precisión
        </div>
        <SliderField
          label="Enfoque (Unsharp Mask)"
          valueLabel={`${Math.round(transform.sharpen * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          value={transform.sharpen}
          onChange={(v) => onChange((prev) => ({ ...prev, sharpen: v }))}
        />
        <SliderField
          label="Firmeza de bordes (≤ 64 px)"
          valueLabel={`${Math.round(transform.edgeCrispness * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          value={transform.edgeCrispness}
          onChange={(v) => onChange((prev) => ({ ...prev, edgeCrispness: v }))}
        />
        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-[12px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
            <span>Enfoque adaptativo (16–48 px)</span>
            <input
              type="checkbox"
              checked={transform.adaptiveSharpen}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, adaptiveSharpen: e.target.checked }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-[12px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
            <span>Reescalado en luz lineal progresivo</span>
            <input
              type="checkbox"
              checked={transform.linearLight}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, linearLight: e.target.checked }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>
        </div>
      </div>

      {/* Sliders: Scale, Zoom, Offset X, Offset Y, Corner Radius */}
      <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <SliderField
          label="Escala"
          valueLabel={`${Math.round(transform.scale * 100)}%`}
          min={0.25}
          max={2.0}
          step={0.01}
          value={transform.scale}
          onChange={(v) => onChange((prev) => ({ ...prev, scale: v }))}
        />
        <SliderField
          label="Zoom"
          valueLabel={`${Math.round(transform.zoom * 100)}%`}
          min={0.5}
          max={3.0}
          step={0.05}
          value={transform.zoom}
          onChange={(v) => onChange((prev) => ({ ...prev, zoom: v }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <SliderField
            label="Posición H"
            valueLabel={`${transform.offsetX > 0 ? '+' : ''}${transform.offsetX}%`}
            min={-50}
            max={50}
            step={1}
            value={transform.offsetX}
            onChange={(v) => onChange((prev) => ({ ...prev, offsetX: v }))}
          />
          <SliderField
            label="Posición V"
            valueLabel={`${transform.offsetY > 0 ? '+' : ''}${transform.offsetY}%`}
            min={-50}
            max={50}
            step={1}
            value={transform.offsetY}
            onChange={(v) => onChange((prev) => ({ ...prev, offsetY: v }))}
          />
        </div>
        <SliderField
          label="Esquinas redondeadas"
          valueLabel={`${Math.round(transform.cornerRadius)}%`}
          min={0}
          max={50}
          step={1}
          value={transform.cornerRadius}
          onChange={(v) => onChange((prev) => ({ ...prev, cornerRadius: v }))}
        />
      </div>

      {/* Background controls */}
      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <label className="block text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          Fondo del lienzo
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, backgroundMode: 'transparent' }))}
            className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                transform.backgroundMode === 'transparent' ? 'var(--accent-soft)' : 'var(--bg-input)',
              borderColor:
                transform.backgroundMode === 'transparent'
                  ? 'var(--border-accent)'
                  : 'var(--border-subtle)',
              color:
                transform.backgroundMode === 'transparent'
                  ? 'var(--accent)'
                  : 'var(--text-secondary)',
            }}
          >
            Transparente
          </button>
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, backgroundMode: 'solidColor' }))}
            className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                transform.backgroundMode === 'solidColor' ? 'var(--accent-soft)' : 'var(--bg-input)',
              borderColor:
                transform.backgroundMode === 'solidColor'
                  ? 'var(--border-accent)'
                  : 'var(--border-subtle)',
              color:
                transform.backgroundMode === 'solidColor'
                  ? 'var(--accent)'
                  : 'var(--text-secondary)',
            }}
          >
            Color personalizado
          </button>
        </div>

        {transform.backgroundMode === 'solidColor' && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={
                  /^#[0-9a-fA-F]{6}$/.test(transform.backgroundColor)
                    ? transform.backgroundColor
                    : '#0F172A'
                }
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, backgroundColor: e.target.value.toUpperCase() }))
                }
                className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                style={{ borderColor: 'var(--border-strong)' }}
                aria-label="Selector de color de fondo"
              />
              <input
                type="text"
                value={transform.backgroundColor}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, backgroundColor: e.target.value }))
                }
                placeholder="#0F172A"
                className="studio-input font-mono-num flex-1 px-2.5 py-1.5 text-[12px]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, backgroundColor: hex }))}
                  className="h-5 w-5 rounded-md border transition-transform hover:scale-110"
                  style={{
                    backgroundColor: hex,
                    borderColor:
                      transform.backgroundColor.toUpperCase() === hex
                        ? 'var(--accent)'
                        : 'var(--border-strong)',
                  }}
                  title={hex}
                  aria-label={`Usar color ${hex}`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface SliderFieldProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function SliderField({ label, valueLabel, min, max, step, value, onChange }: SliderFieldProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11.5px]">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono-num font-medium" style={{ color: 'var(--text-primary)' }}>
          {valueLabel}
        </span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}
