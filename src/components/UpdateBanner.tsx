import { ArrowDownToLine, Loader2, RefreshCw, Settings2, X } from 'lucide-react';
import type { UseUpdaterReturn } from '../hooks/useUpdater';
import { formatBytes } from '../utils/format';

interface UpdateBannerProps {
  updater: UseUpdaterReturn;
  onOpenSettings: () => void;
}

export function UpdateBanner({ updater, onOpenSettings }: UpdateBannerProps) {
  const {
    status,
    availableUpdate,
    bannerDismissed,
    downloadedBytes,
    totalBytes,
    progressPct,
    downloadAndInstall,
    dismissBanner,
  } = updater;

  const isVisible =
    !bannerDismissed &&
    availableUpdate !== null &&
    (status === 'available' || status === 'downloading' || status === 'installing');

  if (!isVisible) return null;

  const firstNoteLine = availableUpdate.body
    ?.split('\n')
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find((line) => line.length > 0);

  return (
    <div
      id="update-banner"
      className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5 text-[12.5px]"
      style={{
        backgroundColor: 'var(--accent-soft)',
        borderColor: 'var(--border-accent)',
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-accent)',
            color: 'var(--accent)',
          }}
        >
          {status === 'downloading' || status === 'installing' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArrowDownToLine className="h-3.5 w-3.5" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              {status === 'installing'
                ? `Instalando Windows Icon Studio v${availableUpdate.version}…`
                : status === 'downloading'
                  ? `Descargando actualización v${availableUpdate.version}`
                  : `Nueva versión disponible: v${availableUpdate.version}`}
            </span>
            <span
              className="font-mono-num rounded px-1.5 py-0.5 text-[10.5px] font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--accent)',
              }}
            >
              v{availableUpdate.currentVersion} → v{availableUpdate.version}
            </span>
          </div>

          {status === 'downloading' ? (
            <div className="mt-1.5 flex items-center gap-2.5">
              <div
                className="h-1.5 flex-1 overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${progressPct ?? 35}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>
              <span
                className="font-mono-num shrink-0 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                {progressPct !== null ? `${progressPct}% · ` : ''}
                {formatBytes(downloadedBytes)}
                {totalBytes ? ` / ${formatBytes(totalBytes)}` : ''}
              </span>
            </div>
          ) : (
            <div
              className="truncate text-[11.5px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {status === 'installing'
                ? 'La aplicación se cerrará unos segundos y se volverá a abrir automáticamente.'
                : firstNoteLine ?? 'Incluye mejoras firmadas verificadas antes de instalarse.'}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {status === 'available' && (
          <>
            <button
              type="button"
              onClick={onOpenSettings}
              className="btn-secondary flex items-center gap-1.5 px-2.5 py-1.5 text-[12px]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Detalles
            </button>
            <button
              id="btn-banner-update-now"
              type="button"
              onClick={() => void downloadAndInstall()}
              className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar ahora
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              className="rounded-lg p-1.5 transition-colors hover:opacity-80"
              style={{ color: 'var(--text-secondary)' }}
              title="Más tarde"
              aria-label="Ocultar aviso de actualización"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
