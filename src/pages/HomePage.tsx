import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderOpen,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { HistoryEntry, NavPage } from '../types';
import { formatBytes, formatLabel, formatRelativeDate } from '../utils/format';

interface HomePageProps {
  onNavigate: (page: NavPage) => void;
  onQuickImport: () => void;
  onOpenMacOsIcons: () => void;
  recentHistory: HistoryEntry[];
}

const CAPABILITIES = [
  {
    icon: Layers,
    title: 'ICO multirresolución real',
    desc: 'Genera independientemente 12 resoluciones (16 a 256 px, incluyendo 72 y 96 px) en formato estándar Windows (BMP 32-bit + PNG 256).',
  },
  {
    icon: Sparkles,
    title: 'Inspector ICNS inteligente',
    desc: 'Detecta todas las representaciones de macOS y selecciona siempre la fuente de mayor calidad.',
  },
  {
    icon: ShieldCheck,
    title: 'Motor Rust de alto rendimiento',
    desc: 'Redimensionamiento alfa-premultiplicado (Lanczos, Bicubic, Bilinear, Nearest) y lotes en paralelo.',
  },
];

export function HomePage({
  onNavigate,
  onQuickImport,
  onOpenMacOsIcons,
  recentHistory,
}: HomePageProps) {
  return (
    <div className="animate-fade-in flex-1 overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Hero section */}
        <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h1
              className="text-[28px] font-semibold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Windows Icon Studio
            </h1>
            <p className="mt-2 text-[14.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Convierte iconos <strong>.icns</strong> de macOS, gráficos vectoriales SVG e imágenes
              rasterizadas en archivos <strong>.ico</strong> multirresolución optimizados para Windows
              10 y Windows 11, con control total y procesamiento 100 % local.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              id="btn-home-import"
              type="button"
              onClick={onQuickImport}
              className="btn-primary flex items-center gap-2 px-4 py-2.5 text-[13px]"
            >
              <FolderOpen className="h-4 w-4" />
              Importar imagen o ICNS
            </button>
            <button
              id="btn-home-batch"
              type="button"
              onClick={() => onNavigate('batch')}
              className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-[13px]"
            >
              <Layers className="h-4 w-4" />
              Conversión por lotes
            </button>
          </div>
        </section>

        {/* Action cards */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('converter')}
            className="studio-card group flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-blue-500/40"
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[14.5px] font-semibold">
                Convertir icono
                <ArrowRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                Ajusta escala, encuadre, fondo, esquinas, algoritmo y previsualiza en escritorio de
                Windows 11.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('batch')}
            className="studio-card group flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-blue-500/40"
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[14.5px] font-semibold">
                Conversión por lotes
                <ArrowRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                Arrastra múltiples archivos o carpetas completas para convertirlos en paralelo sin
                bloquear la interfaz.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenMacOsIcons}
            className="studio-card group flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-blue-500/40"
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[14.5px] font-semibold">
                Explorar macOSicons
                <ArrowRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                Conecta tu clave API oficial de macOSicons.com o importa tus archivos .icns
                descargados sin conexión.
              </p>
            </div>
          </button>
        </section>

        {/* Technical highlights */}
        <section className="grid grid-cols-1 gap-4 border-y py-6 md:grid-cols-3" style={{ borderColor: 'var(--border-subtle)' }}>
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="flex items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <div>
                  <h2 className="text-[13px] font-semibold">{cap.title}</h2>
                  <p className="mt-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    {cap.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Supported formats + Recent conversions */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="studio-card p-5 lg:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold">
                <Clock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                Conversiones recientes
              </h2>
              {recentHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-[12px] font-medium hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Ver todo
                </button>
              )}
            </div>

            {recentHistory.length === 0 ? (
              <div className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                Aún no has exportado ningún icono. Importa un archivo para comenzar.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {recentHistory.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success)' }} />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{entry.sourceName}</div>
                        <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatLabel(entry.format)} · {entry.resolutions.length} capas ·{' '}
                          {formatRelativeDate(entry.timestamp)}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num shrink-0 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      {formatBytes(entry.fileSizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="studio-card p-5 lg:col-span-2">
            <h2 className="mb-3 text-[14px] font-semibold">Formatos compatibles</h2>
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="mb-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Entrada
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['ICNS', 'PNG', 'JPG / JPEG', 'WEBP', 'SVG', 'BMP', 'TIFF'].map((f) => (
                    <span
                      key={f}
                      className="font-mono-num rounded-md border px-2 py-0.5 text-[11px]"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: f === 'ICNS' ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Salida
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['ICO (Windows 16–256)', 'PNG', 'PNG transparente'].map((f) => (
                    <span
                      key={f}
                      className="font-mono-num rounded-md border px-2 py-0.5 text-[11px]"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--border-accent)',
                        color: 'var(--accent)',
                      }}
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>
              <p className="pt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                Compatible con Windows 10 y Windows 11. Todos los archivos ICO se validan
                estructuralmente antes de guardarse en disco.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
