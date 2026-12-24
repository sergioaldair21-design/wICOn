import { useState } from 'react';
import { Folder, Grid, Monitor, Search } from 'lucide-react';
import type { ResolutionPreview } from '../types';
import { formatBytes } from '../utils/format';

interface WindowsIconSimulatorProps {
  resolutions: ResolutionPreview[];
  defaultIconName: string;
}

type SimulatorTab = 'grid' | 'desktop';
type DesktopScale = 16 | 32 | 48 | 72 | 96 | 128 | 256;
type WallpaperStyle = 'dark-bloom' | 'light-bloom' | 'solid-dark' | 'solid-light';

const DESKTOP_SCALES: Array<{ size: DesktopScale; label: string }> = [
  { size: 16, label: 'Pequeños (16 px)' },
  { size: 32, label: 'Lista / Barra (32 px)' },
  { size: 48, label: 'Medianos (48 px)' },
  { size: 72, label: 'Escritorio 150% (72 px)' },
  { size: 96, label: 'Grandes (96 px)' },
  { size: 128, label: 'Muy grandes (128 px)' },
  { size: 256, label: 'Extra grandes (256 px)' },
];

export function WindowsIconSimulator({
  resolutions,
  defaultIconName,
}: WindowsIconSimulatorProps) {
  const [tab, setTab] = useState<SimulatorTab>('grid');
  const [surface, setSurface] = useState<'dark' | 'light'>('dark');
  const [zoomSmall, setZoomSmall] = useState(false);
  const [crispPixels, setCrispPixels] = useState(true);
  const [desktopScale, setDesktopScale] = useState<DesktopScale>(48);
  const [wallpaper, setWallpaper] = useState<WallpaperStyle>('dark-bloom');
  const [shortcutName, setShortcutName] = useState(defaultIconName.replace(/\.[^.]+$/, ''));

  const pickBestFrame = (targetSize: number): ResolutionPreview | undefined => {
    const exact = resolutions.find((r) => r.size === targetSize);
    if (exact) return exact;
    const larger = resolutions.find((r) => r.size > targetSize);
    return larger ?? resolutions[resolutions.length - 1];
  };

  const activeDesktopFrame = pickBestFrame(desktopScale);
  const taskbarFrame = pickBestFrame(24) ?? pickBestFrame(32);

  const wallpaperClass =
    wallpaper === 'dark-bloom'
      ? 'win-wall-dark'
      : wallpaper === 'light-bloom'
        ? 'win-wall-light'
        : wallpaper === 'solid-dark'
          ? ''
          : '';
  const wallpaperStyle =
    wallpaper === 'solid-dark'
      ? { backgroundColor: '#11151d' }
      : wallpaper === 'solid-light'
        ? { backgroundColor: '#eef2f7' }
        : undefined;
  const isLightWallpaper = wallpaper === 'light-bloom' || wallpaper === 'solid-light';

  return (
    <div className="studio-card overflow-hidden">
      {/* Header tabs */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
          <button
            id="sim-tab-grid"
            type="button"
            onClick={() => setTab('grid')}
            className="flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition-colors"
            style={{
              backgroundColor: tab === 'grid' ? 'var(--bg-surface-elevated)' : 'transparent',
              color: tab === 'grid' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <Grid className="h-3.5 w-3.5" />
            Cuadrícula (16–256 px)
          </button>
          <button
            id="sim-tab-desktop"
            type="button"
            onClick={() => setTab('desktop')}
            className="flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition-colors"
            style={{
              backgroundColor: tab === 'desktop' ? 'var(--bg-surface-elevated)' : 'transparent',
              color: tab === 'desktop' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <Monitor className="h-3.5 w-3.5" />
            Escritorio Windows 11
          </button>
        </div>

        {tab === 'grid' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCrispPixels((c) => !c)}
              className="rounded-md border px-2 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: crispPixels ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: crispPixels ? 'var(--border-accent)' : 'var(--border-subtle)',
                color: crispPixels ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Desactiva el suavizado DPI de WebView2 en capas pequeñas para mostrar cada píxel exacto"
            >
              Píxeles nítidos (sin suavizado DPI)
            </button>
            <button
              type="button"
              onClick={() => setZoomSmall((z) => !z)}
              className="rounded-md border px-2 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: zoomSmall ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: zoomSmall ? 'var(--border-accent)' : 'var(--border-subtle)',
                color: zoomSmall ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              Ampliar capas pequeñas
            </button>
            <button
              type="button"
              onClick={() => setSurface((s) => (s === 'dark' ? 'light' : 'dark'))}
              className="rounded-md border px-2 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Fondo {surface === 'dark' ? 'claro' : 'oscuro'}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {DESKTOP_SCALES.map((opt) => (
              <button
                key={opt.size}
                type="button"
                onClick={() => setDesktopScale(opt.size)}
                className="font-mono-num rounded-md border px-2 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor:
                    desktopScale === opt.size ? 'var(--accent-soft)' : 'var(--bg-input)',
                  borderColor:
                    desktopScale === opt.size ? 'var(--border-accent)' : 'var(--border-subtle)',
                  color: desktopScale === opt.size ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {opt.size}px
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'grid' ? (
        <div className="p-4">
          {resolutions.length === 0 ? (
            <div className="py-10 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              Selecciona al menos una resolución para previsualizar las capas.
            </div>
          ) : (
            <div className="flex flex-wrap items-end justify-start gap-3">
              {resolutions.map((res) => {
                const displaySize = zoomSmall && res.size < 48 ? 64 : res.size;
                const useCrisp = (crispPixels && res.size <= 48) || (zoomSmall && res.size < 48);
                return (
                  <div
                    key={res.size}
                    className="flex flex-col items-center gap-2 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className={`flex items-center justify-center rounded-lg border ${
                        surface === 'dark' ? 'checker-dark checker-sm' : 'checker-light checker-sm'
                      }`}
                      style={{
                        borderColor: 'var(--border-subtle)',
                        minWidth: Math.max(displaySize + 16, 62),
                        minHeight: Math.max(displaySize + 16, 62),
                      }}
                    >
                      <img
                        src={res.dataUrl}
                        alt={`Capa ICO ${res.size}x${res.size}`}
                        width={displaySize}
                        height={displaySize}
                        className={useCrisp ? 'pixelated' : ''}
                        style={{ width: displaySize, height: displaySize }}
                      />
                    </div>
                    <div className="text-center leading-tight">
                      <div className="font-mono-num text-[11.5px] font-semibold">
                        {res.size}×{res.size}
                      </div>
                      <div className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {formatBytes(res.pngBytes)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          {/* Desktop preview toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[11.5px]"
            style={{ backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-muted)' }}>Etiqueta:</span>
              <input
                type="text"
                value={shortcutName}
                onChange={(e) => setShortcutName(e.target.value)}
                className="studio-input w-40 px-2 py-0.5 text-[11.5px]"
                placeholder="Mi Aplicación"
              />
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'dark-bloom', label: 'Bloom oscuro' },
                  { id: 'light-bloom', label: 'Bloom claro' },
                  { id: 'solid-dark', label: 'Oscuro' },
                  { id: 'solid-light', label: 'Claro' },
                ] as const
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWallpaper(w.id)}
                  className="rounded border px-2 py-0.5 text-[10.5px]"
                  style={{
                    backgroundColor: wallpaper === w.id ? 'var(--accent-soft)' : 'transparent',
                    borderColor: wallpaper === w.id ? 'var(--border-accent)' : 'var(--border-subtle)',
                    color: wallpaper === w.id ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Windows 11 Desktop Mockup */}
          <div
            className={`relative flex min-h-[300px] flex-col justify-between overflow-hidden ${wallpaperClass}`}
            style={wallpaperStyle}
          >
            {/* Desktop icons area */}
            <div className="flex flex-wrap items-start gap-6 p-6">
              {/* Target converted icon */}
              <div
                className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-colors"
                style={{
                  backgroundColor: isLightWallpaper
                    ? 'rgba(37, 99, 235, 0.14)'
                    : 'rgba(255, 255, 255, 0.08)',
                  border: `1px solid ${
                    isLightWallpaper ? 'rgba(37, 99, 235, 0.25)' : 'rgba(255, 255, 255, 0.14)'
                  }`,
                }}
              >
                {activeDesktopFrame && (
                  <img
                    src={activeDesktopFrame.dataUrl}
                    alt={`Vista previa escritorio ${desktopScale}px`}
                    style={{
                      width: Math.min(desktopScale, 200),
                      height: Math.min(desktopScale, 200),
                    }}
                  />
                )}
                <span
                  className="max-w-[120px] truncate text-center text-[11.5px] font-medium"
                  style={{
                    color: isLightWallpaper ? '#0f172a' : '#f8fafc',
                    textShadow: isLightWallpaper ? 'none' : '0 1px 3px rgba(0,0,0,0.75)',
                  }}
                >
                  {shortcutName || 'Mi App'}
                </span>
              </div>

              {/* Neighboring reference folder */}
              <div className="flex flex-col items-center gap-1.5 p-2 opacity-80">
                <div
                  className="flex items-center justify-center rounded-lg"
                  style={{
                    width: Math.min(Math.max(desktopScale, 24), 72),
                    height: Math.min(Math.max(desktopScale, 24), 72),
                  }}
                >
                  <Folder
                    className="h-full w-full"
                    style={{ color: '#f5b942', fill: 'rgba(245, 185, 66, 0.78)' }}
                  />
                </div>
                <span
                  className="text-[11.5px]"
                  style={{
                    color: isLightWallpaper ? '#0f172a' : '#f8fafc',
                    textShadow: isLightWallpaper ? 'none' : '0 1px 3px rgba(0,0,0,0.75)',
                  }}
                >
                  Proyectos
                </span>
              </div>
            </div>

            {/* Windows 11 Taskbar */}
            <div
              className="flex h-12 items-center justify-center gap-2 border-t px-4 backdrop-blur-xl"
              style={{
                backgroundColor: isLightWallpaper
                  ? 'rgba(243, 246, 252, 0.78)'
                  : 'rgba(18, 22, 31, 0.78)',
                borderColor: isLightWallpaper
                  ? 'rgba(15, 23, 42, 0.08)'
                  : 'rgba(255, 255, 255, 0.08)',
              }}
            >
              {/* Start Button */}
              <div className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-white/10">
                <div className="grid grid-cols-2 gap-[2px]">
                  <span className="h-[7px] w-[7px] rounded-[1px] bg-sky-400" />
                  <span className="h-[7px] w-[7px] rounded-[1px] bg-blue-400" />
                  <span className="h-[7px] w-[7px] rounded-[1px] bg-blue-500" />
                  <span className="h-[7px] w-[7px] rounded-[1px] bg-sky-500" />
                </div>
              </div>

              {/* Search pill */}
              <div
                className="flex h-7 items-center gap-2 rounded-full border px-3 text-[11px]"
                style={{
                  backgroundColor: isLightWallpaper
                    ? 'rgba(255, 255, 255, 0.7)'
                    : 'rgba(255, 255, 255, 0.07)',
                  borderColor: isLightWallpaper
                    ? 'rgba(15, 23, 42, 0.1)'
                    : 'rgba(255, 255, 255, 0.1)',
                  color: isLightWallpaper ? '#475569' : '#cbd5e1',
                }}
              >
                <Search className="h-3 w-3" />
                <span>Buscar</span>
              </div>

              {/* Pinned Explorer */}
              <div className="flex h-9 w-9 items-center justify-center rounded-md">
                <Folder className="h-5 w-5" style={{ color: '#f5b942', fill: 'rgba(245, 185, 66, 0.75)' }} />
              </div>

              {/* Active Pinned Target Icon (exact 24px/32px render) */}
              <div
                className="relative flex h-9 w-9 items-center justify-center rounded-md border"
                style={{
                  backgroundColor: isLightWallpaper
                    ? 'rgba(255, 255, 255, 0.65)'
                    : 'rgba(255, 255, 255, 0.09)',
                  borderColor: isLightWallpaper
                    ? 'rgba(15, 23, 42, 0.08)'
                    : 'rgba(255, 255, 255, 0.12)',
                }}
                title="Icono fijado en la barra de tareas (24 px)"
              >
                {taskbarFrame && (
                  <img
                    src={taskbarFrame.dataUrl}
                    alt="Icono en barra de tareas"
                    className="h-6 w-6 object-contain"
                  />
                )}
                <span className="absolute bottom-[2px] h-[3px] w-3 rounded-full bg-blue-400" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
