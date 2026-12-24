import { Check, Grid2x2 } from 'lucide-react';
import { STANDARD_RESOLUTIONS } from '../types';

interface ResolutionSelectorProps {
  selected: number[];
  onChange: (next: number[]) => void;
}

const PRESETS: Array<{ label: string; sizes: number[] }> = [
  { label: 'Todas Windows + HiDPI (12)', sizes: [16, 20, 24, 32, 40, 48, 60, 64, 72, 96, 128, 256] },
  { label: 'Escritorio estándar (8)', sizes: [16, 24, 32, 48, 64, 72, 96, 256] },
  { label: 'Compacto (5)', sizes: [16, 32, 48, 96, 256] },
  { label: 'Alta densidad (6)', sizes: [48, 64, 72, 96, 128, 256] },
];

export function ResolutionSelector({ selected, onChange }: ResolutionSelectorProps) {
  const toggleSize = (size: number) => {
    if (selected.includes(size)) {
      if (selected.length === 1) return;
      onChange(selected.filter((s) => s !== size));
    } else {
      onChange([...selected, size].sort((a, b) => a - b));
    }
  };

  return (
    <div className="studio-card p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Grid2x2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h3 className="text-[13px] font-semibold">Resoluciones incluidas en ICO</h3>
        </div>
        <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {selected.length} / {STANDARD_RESOLUTIONS.length} capas ICO
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
        {STANDARD_RESOLUTIONS.map((size) => {
          const active = selected.includes(size);
          return (
            <button
              key={size}
              type="button"
              onClick={() => toggleSize(size)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-lg border py-2 transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
                color: active ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <div className="flex items-center gap-1">
                {active && <Check className="h-3 w-3" />}
                <span className="font-mono-num text-[12px] font-semibold">{size}</span>
              </div>
              <span className="font-mono-num text-[9.5px] opacity-80">×{size}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange(preset.sizes)}
            className="rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}
