import { AlertTriangle, Award, Check, Layers } from 'lucide-react';
import type { IcnsInspectionResult } from '../types';

interface IcnsInspectorPanelProps {
  inspection: IcnsInspectionResult;
  activeIndex: number;
  onSelectEntry: (index: number) => void;
  disabled?: boolean;
}

export function IcnsInspectorPanel({
  inspection,
  activeIndex,
  onSelectEntry,
  disabled = false,
}: IcnsInspectorPanelProps) {
  return (
    <div className="studio-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h3 className="text-[13px] font-semibold">Capas detectadas en ICNS</h3>
        </div>
        <span
          className="font-mono-num rounded px-2 py-0.5 text-[11px]"
          style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
        >
          {inspection.entries.length} {inspection.entries.length === 1 ? 'imagen' : 'imágenes'}
        </span>
      </div>

      <p className="mb-3 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
        Ordenadas por calidad descendente. Windows Icon Studio prioriza automáticamente la
        resolución más alta disponible como fuente maestra.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {inspection.entries.map((entry) => {
          const isSelected = entry.index === activeIndex;
          return (
            <button
              key={`${entry.osType}-${entry.index}`}
              type="button"
              disabled={disabled}
              onClick={() => onSelectEntry(entry.index)}
              className="group relative flex flex-col items-start gap-1.5 rounded-lg border p-2 text-left transition-all"
              style={{
                backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: isSelected ? 'var(--border-accent)' : 'var(--border-subtle)',
              }}
            >
              <div className="checker-dark checker-sm flex h-14 w-full items-center justify-center rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                <img
                  src={entry.thumbnailDataUrl}
                  alt={`Capa ICNS ${entry.width}x${entry.height}`}
                  className="h-11 w-11 object-contain"
                />
              </div>

              <div className="w-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-num text-[11.5px] font-semibold">
                    {entry.width}×{entry.height}
                  </span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <span
                    className="font-mono-num text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {entry.osType}
                  </span>
                  {entry.density === 2 && (
                    <span
                      className="rounded px-1 text-[9.5px] font-medium"
                      style={{ backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)' }}
                    >
                      2x
                    </span>
                  )}
                  {entry.hasAlpha && (
                    <span
                      className="rounded px-1 text-[9.5px] font-medium"
                      style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                    >
                      Alfa
                    </span>
                  )}
                </div>
              </div>

              {entry.isRecommended && (
                <div
                  className="mt-0.5 flex w-full items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-semibold"
                  style={{ backgroundColor: 'rgba(59, 130, 246, 0.2)', color: 'var(--accent)' }}
                >
                  <Award className="h-3 w-3 shrink-0" />
                  Mejor calidad
                </div>
              )}
            </button>
          );
        })}
      </div>

      {inspection.warnings.length > 0 && (
        <div
          className="mt-3 flex items-start gap-2 rounded-lg border p-2.5 text-[11px]"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'rgba(245, 158, 11, 0.35)',
            color: 'var(--warning)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="space-y-0.5">
            {inspection.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
