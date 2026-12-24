import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { tauriApi } from '../services/tauriApi';
import type {
  LoadImageResponse,
  MacOsIconHit,
  MacOsIconsCapabilityStatus,
} from '../types';
import { extractErrorMessage } from '../utils/format';

interface MacOsIconsModalProps {
  open: boolean;
  onClose: () => void;
  onIconLoaded: (response: LoadImageResponse) => void;
  onOpenSettings: () => void;
}

export function MacOsIconsModal({
  open,
  onClose,
  onIconLoaded,
  onOpenSettings,
}: MacOsIconsModalProps) {
  const [status, setStatus] = useState<MacOsIconsCapabilityStatus | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<MacOsIconHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    tauriApi
      .getMacOsIconsStatus()
      .then(setStatus)
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setError(null);
    setIsSearching(true);
    try {
      const res = await tauriApi.searchMacOsIcons(query.trim(), 18, 1);
      setHits(res.hits);
      setTotalHits(res.totalHits);
    } catch (err) {
      setError(extractErrorMessage(err));
      setHits([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleImport = async (hit: MacOsIconHit) => {
    const url = hit.icnsUrl ?? hit.iosUrl ?? hit.lowResPngUrl;
    if (!url) {
      setError('Este icono no incluye una URL de descarga compatible.');
      return;
    }
    setError(null);
    setDownloadingName(hit.appName);
    try {
      const response = await tauriApi.downloadMacOsIconAndLoad(url, hit.appName);
      onIconLoaded(response);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setDownloadingName(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="macosicons-modal-title"
    >
      <div
        className="animate-fade-in flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <div>
              <h2 id="macosicons-modal-title" className="text-[15px] font-semibold">
                Integración con macOSicons.com
              </h2>
              <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                API oficial verificada · Sin credenciales de Apple · Modo local siempre disponible
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Cerrar ventana"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status card */}
          {status && (
            <div
              className="rounded-xl border p-3.5 text-[12px]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <ShieldCheck className="h-4 w-4" style={{ color: 'var(--success)' }} />
                  Endpoint oficial: <code className="font-mono-num text-[11px]">{status.endpoint}</code>
                </div>
                <span
                  className="rounded px-2 py-0.5 text-[10.5px] font-medium"
                  style={{
                    backgroundColor: status.apiKeyConfigured
                      ? 'var(--success-soft)'
                      : 'var(--warning-soft)',
                    color: status.apiKeyConfigured ? 'var(--success)' : 'var(--warning)',
                  }}
                >
                  {status.apiKeyConfigured ? 'API Key configurada' : 'Sin API Key (modo manual)'}
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {status.freeTierNote}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void tauriApi.openExternalUrl(status.browseUrl)}
                  className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[11.5px]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir macosicons.com
                </button>
                <button
                  type="button"
                  onClick={() => void tauriApi.openExternalUrl(status.developersUrl)}
                  className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[11.5px]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Obtener clave API gratuita
                </button>
                {!status.apiKeyConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-[11.5px]"
                  >
                    Configurar API Key
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Search Form */}
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar icono (ej. Safari, VS Code, Notion, Spotify)…"
                className="studio-input w-full py-2 pl-9 pr-3 text-[13px]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !query.trim() || !status?.apiKeyConfigured}
              className="btn-primary px-4 py-2 text-[13px]"
            >
              {isSearching ? 'Buscando…' : 'Buscar'}
            </button>
          </form>

          {error && (
            <div
              className="flex items-start gap-2 rounded-lg border p-3 text-[12px]"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'rgba(239, 68, 68, 0.35)',
                color: 'var(--danger)',
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Search Results Grid */}
          {hits.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                Mostrando {hits.length} de {totalHits} resultados
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {hits.map((hit, idx) => (
                  <div
                    key={`${hit.appName}-${idx}`}
                    className="flex flex-col gap-2 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="checker-dark checker-sm flex h-24 items-center justify-center rounded-lg border" style={{ borderColor: 'var(--border-subtle)' }}>
                      {hit.lowResPngUrl ? (
                        <img
                          src={hit.lowResPngUrl}
                          alt={hit.appName}
                          className="h-16 w-16 object-contain"
                        />
                      ) : (
                        <Globe className="h-8 w-8 opacity-40" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold">{hit.appName}</div>
                      <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {hit.credit ? `Por ${hit.credit}` : hit.category ?? 'Icono macOS'}
                      </div>
                      {hit.downloads !== null && (
                        <div className="font-mono-num mt-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {hit.downloads.toLocaleString('es-ES')} descargas
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={downloadingName !== null}
                      onClick={() => void handleImport(hit)}
                      className="btn-secondary flex w-full items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {downloadingName === hit.appName
                        ? 'Descargando…'
                        : hit.icnsUrl
                          ? 'Importar ICNS'
                          : 'Importar PNG'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!status?.apiKeyConfigured && (
            <p className="mx-auto max-w-lg text-center text-[12px] text-balance" style={{ color: 'var(--text-muted)' }}>
              También puedes descargar cualquier <strong>.icns</strong> desde{' '}
              <button
                type="button"
                onClick={() => void tauriApi.openExternalUrl('https://macosicons.com/')}
                className="underline"
                style={{ color: 'var(--accent)' }}
              >
                macosicons.com
              </button>{' '}
              y arrastrarlo aquí sin conexión.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
