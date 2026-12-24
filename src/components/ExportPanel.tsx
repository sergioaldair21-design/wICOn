import { useState } from 'react';
import { CheckCircle2, Download, FolderOpen, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  type ExportFormat,
  type ExportResult,
  type RenderPreviewResult,
  type SourceImageInfo,
} from '../types';
import { formatBytes, formatLabel } from '../utils/format';
import { tauriApi } from '../services/tauriApi';

interface ExportPanelProps {
  sourceInfo: SourceImageInfo;
  preview: RenderPreviewResult | null;
  exportFormat: ExportFormat;
  onChangeFormat: (fmt: ExportFormat) => void;
  selectedResolutions: number[];
  pngSize: number;
  onChangePngSize: (size: number) => void;
  isExporting: boolean;
  lastExport: ExportResult | null;
  onExport: () => void;
}

const PNG_SIZES = [16, 24, 32, 48, 64, 72, 96, 128, 256, 512, 1024];

export function ExportPanel({
  sourceInfo,
  preview,
  exportFormat,
  onChangeFormat,
  selectedResolutions,
  pngSize,
  onChangePngSize,
  isExporting,
  lastExport,
  onExport,
}: ExportPanelProps) {
  const [cacheNotice, setCacheNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshingCache, setRefreshingCache] = useState(false);

  const handleRefreshIconCache = async () => {
    setRefreshingCache(true);
    setCacheNotice(null);
    try {
      const msg = await tauriApi.refreshWindowsIconCache();
      setCacheNotice({ ok: true, text: msg });
    } catch (err) {
      setCacheNotice({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setRefreshingCache(false);
    }
  };

  const maxSelectedRes =
    selectedResolutions.length > 0 ? Math.max(...selectedResolutions) : 256;

  const estimatedBytes =
    exportFormat === 'ico'
      ? preview?.estimatedIcoBytes ?? 0
      : preview?.resolutions.find((r) => r.size === pngSize)?.pngBytes ?? 0;

  return (
    <div className="studio-card flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">Exportación</h3>
        <span
          className="font-mono-num rounded px-1.5 py-0.5 text-[10.5px] font-medium"
          style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-muted)' }}
        >
          {formatLabel(exportFormat)}
        </span>
      </div>

      {/* Format selection */}
      <div className="grid grid-cols-1 gap-1.5">
        {(
          [
            {
              id: 'ico',
              label: 'ICO multirresolución',
              desc: 'Estándar Windows: BMP 32-bit (<256 px) + PNG 256 px',
            },
            {
              id: 'png',
              label: 'PNG',
              desc: 'Imagen individual respetando el fondo actual',
            },
            {
              id: 'pngTransparent',
              label: 'PNG con transparencia',
              desc: 'Canal alfa RGBA preservado en fondo transparente',
            },
          ] as const
        ).map((opt) => {
          const active = exportFormat === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFormat(opt.id)}
              className="rounded-lg border px-3 py-2 text-left transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
              }}
            >
              <div
                className="text-[12px] font-semibold"
                style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
              >
                {opt.label}
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {opt.desc}
              </div>
            </button>
          );
        })}
      </div>

      {exportFormat !== 'ico' && (
        <div className="space-y-1.5">
          <label className="block text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Resolución de salida PNG
          </label>
          <select
            value={pngSize}
            onChange={(e) => onChangePngSize(Number(e.target.value))}
            className="studio-input font-mono-num w-full px-3 py-2 text-[12px]"
          >
            {PNG_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} × {s} px
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Real file telemetry card */}
      <div
        className="space-y-2 rounded-lg border p-3 text-[12px]"
        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
      >
        <InfoRow
          label="Dimensiones"
          value={
            exportFormat === 'ico'
              ? `Hasta ${maxSelectedRes}×${maxSelectedRes} px`
              : `${pngSize}×${pngSize} px`
          }
        />
        <InfoRow
          label="Resoluciones"
          value={
            exportFormat === 'ico'
              ? `${selectedResolutions.length} (${selectedResolutions.join(', ')})`
              : '1 capa'
          }
        />
        <InfoRow
          label="Peso estimado"
          value={estimatedBytes > 0 ? formatBytes(estimatedBytes) : '—'}
        />
        <InfoRow label="Formato" value={formatLabel(exportFormat)} />
        <InfoRow
          label="Transparencia"
          value={
            exportFormat === 'pngTransparent'
              ? sourceInfo.hasAlpha
                ? 'Preservada (RGBA)'
                : 'Sin alfa de origen'
              : preview?.hasTransparency
                ? 'Activa (32-bit RGBA)'
                : 'Opaco'
          }
          highlight={preview?.hasTransparency || exportFormat === 'pngTransparent'}
        />
      </div>

      <button
        id="btn-export-primary"
        type="button"
        onClick={onExport}
        disabled={isExporting || (exportFormat === 'ico' && selectedResolutions.length === 0)}
        className="btn-primary flex w-full items-center justify-center gap-2 px-4 py-2.5 text-[13px]"
      >
        <Download className="h-4 w-4" />
        {isExporting
          ? 'Exportando y validando…'
          : exportFormat === 'ico'
            ? 'Exportar ICO multirresolución'
            : 'Exportar PNG'}
      </button>

      {lastExport && (
        <div
          className="animate-fade-in space-y-2 rounded-lg border p-3 text-[11.5px]"
          style={{
            backgroundColor: 'var(--success-soft)',
            borderColor: 'rgba(34, 197, 94, 0.35)',
          }}
        >
          <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--success)' }}>
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Exportado correctamente ({formatBytes(lastExport.fileSizeBytes)})
          </div>
          {lastExport.validation && (
            <div className="flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--success)' }} />
              Validado: {lastExport.validation.entryCount} capas
              {lastExport.validation.allPngEncoded
                ? ' · 100% PNG'
                : ' · Estándar Windows (BMP + PNG 256)'}
            </div>
          )}
          <div
            className="selectable truncate font-mono-num text-[10.5px]"
            style={{ color: 'var(--text-secondary)' }}
            title={lastExport.outputPath}
          >
            {lastExport.outputPath}
          </div>
          <button
            type="button"
            onClick={() => void tauriApi.revealFile(lastExport.outputPath)}
            className="btn-secondary flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-[11.5px]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Mostrar en carpeta
          </button>
          {lastExport.format === 'ico' && (
            <>
              <button
                type="button"
                disabled={refreshingCache}
                onClick={() => void handleRefreshIconCache()}
                className="btn-secondary flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-[11.5px] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingCache ? 'animate-spin' : ''}`} />
                Refrescar caché de iconos de Windows
              </button>
              {cacheNotice && (
                <div
                  className="text-[10.5px]"
                  style={{ color: cacheNotice.ok ? 'var(--text-secondary)' : '#f87171' }}
                >
                  {cacheNotice.text}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function InfoRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span
        className="font-mono-num truncate text-right font-medium"
        style={{ color: highlight ? 'var(--success)' : 'var(--text-primary)' }}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}
