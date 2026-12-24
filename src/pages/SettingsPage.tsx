import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  FolderOutput,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { ResolutionSelector } from '../components/ResolutionSelector';
import type { UseUpdaterReturn } from '../hooks/useUpdater';
import { tauriApi } from '../services/tauriApi';
import { GITHUB_RELEASES_URL } from '../services/updaterApi';
import type {
  AppSettings,
  FitMode,
  MacOsIconsCapabilityStatus,
  ResizeAlgorithm,
  ThemeMode,
} from '../types';
import { formatBytes } from '../utils/format';

interface SettingsPageProps {
  settings: AppSettings;
  updater: UseUpdaterReturn;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onError: (title: string, detail: string) => void;
}

export function SettingsPage({ settings, updater, onSaveSettings, onError }: SettingsPageProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [apiStatus, setApiStatus] = useState<MacOsIconsCapabilityStatus | null>(null);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    tauriApi
      .getMacOsIconsStatus()
      .then(setApiStatus)
      .catch(() => {});
  }, [settings.macosiconsApiKey]);

  const handleSave = async () => {
    await onSaveSettings(draft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handlePickDefaultDir = async () => {
    try {
      const dir = await tauriApi.pickDirectory('Elegir carpeta de exportación predeterminada');
      if (dir) setDraft((prev) => ({ ...prev, defaultOutputDir: dir }));
    } catch (err) {
      onError('No se pudo abrir el selector', err instanceof Error ? err.message : String(err));
    }
  };

  const handleRefreshIconCache = async () => {
    setRefreshingCache(true);
    setCacheNotice(null);
    try {
      const msg = await tauriApi.refreshWindowsIconCache();
      setCacheNotice(msg);
    } catch (err) {
      onError(
        'No se pudo refrescar la caché de iconos',
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      setRefreshingCache(false);
    }
  };

  return (
    <div className="animate-fade-in flex flex-1 flex-col overflow-hidden">
      <header
        className="flex shrink-0 items-center justify-between border-b px-6 py-3.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight">Configuración</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Preferencias del motor Rust, apariencia, codificación ICO e integración oficial con macOSicons
          </p>
        </div>

        <button
          id="btn-settings-save"
          type="button"
          onClick={() => void handleSave()}
          className="btn-primary flex items-center gap-2 px-4 py-2 text-[12.5px]"
        >
          {savedNotice ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {savedNotice ? 'Guardado' : 'Guardar cambios'}
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Appearance */}
          <section className="studio-card space-y-3 p-5">
            <h2 className="text-[14px] font-semibold">Apariencia</h2>
            <div className="grid grid-cols-2 gap-2">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => {
                const active = draft.theme === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, theme: mode }))}
                    className="rounded-lg border px-4 py-2.5 text-left text-[13px] font-medium transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                      borderColor: active ? 'var(--border-accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {mode === 'dark' ? 'Modo oscuro (predeterminado)' : 'Modo claro'}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Automatic Updates */}
          <section id="settings-updates-section" className="studio-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <h2 className="text-[14px] font-semibold">Actualizaciones automáticas</h2>
              </div>
              <span
                className="font-mono-num rounded-md border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Versión actual: v{updater.appVersion}
              </span>
            </div>

            <div
              className="rounded-lg border p-3.5 text-[12px]"
              style={{
                backgroundColor:
                  updater.status === 'available' ||
                  updater.status === 'downloading' ||
                  updater.status === 'installing'
                    ? 'var(--accent-soft)'
                    : 'var(--bg-input)',
                borderColor:
                  updater.status === 'available' ||
                  updater.status === 'downloading' ||
                  updater.status === 'installing'
                    ? 'var(--border-accent)'
                    : 'var(--border-subtle)',
              }}
            >
              {updater.status === 'idle' && (
                <div style={{ color: 'var(--text-secondary)' }}>
                  Las actualizaciones se verifican mediante firma criptográfica Ed25519 desde GitHub Releases. Si no tienes conexión, la aplicación sigue funcionando al 100 %.
                </div>
              )}

              {updater.status === 'unsupported' && (
                <div style={{ color: 'var(--text-secondary)' }}>
                  Vista previa en navegador: la comprobación e instalación automática solo se ejecuta en la aplicación instalada para Windows.
                </div>
              )}

              {updater.status === 'checking' && (
                <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--accent)' }}>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Comprobando nuevas versiones en GitHub Releases…
                </div>
              )}

              {updater.status === 'upToDate' && (
                <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--success)' }}>
                  <CheckCircle2 className="h-4 w-4" />
                  Estudio actualizado (v{updater.appVersion}). No hay versiones más recientes.
                </div>
              )}

              {updater.status === 'available' && updater.availableUpdate && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <ArrowDownToLine className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      Nueva versión disponible: v{updater.availableUpdate.version}
                    </div>
                    <button
                      id="btn-settings-install-update"
                      type="button"
                      onClick={() => void updater.downloadAndInstall()}
                      className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Descargar e instalar ahora
                    </button>
                  </div>
                  {updater.availableUpdate.body && (
                    <p
                      className="whitespace-pre-line text-[11.5px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {updater.availableUpdate.body}
                    </p>
                  )}
                </div>
              )}

              {updater.status === 'downloading' && updater.availableUpdate && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-medium" style={{ color: 'var(--text-primary)' }}>
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
                      Descargando v{updater.availableUpdate.version}…
                    </span>
                    <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      {updater.progressPct !== null ? `${updater.progressPct}% · ` : ''}
                      {formatBytes(updater.downloadedBytes)}
                      {updater.totalBytes ? ` / ${formatBytes(updater.totalBytes)}` : ''}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${updater.progressPct ?? 35}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              )}

              {updater.status === 'installing' && updater.availableUpdate && (
                <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--accent)' }}>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Instalando v{updater.availableUpdate.version}… La aplicación se reiniciará automáticamente.
                </div>
              )}

              {updater.status === 'error' && (
                <div className="flex items-start gap-2" style={{ color: '#f87171' }}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{updater.errorMessage ?? 'No se pudo comprobar si hay actualizaciones.'}</span>
                </div>
              )}

              {updater.lastCheckedAt && updater.status !== 'checking' && (
                <div className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Última comprobación:{' '}
                  {new Date(updater.lastCheckedAt).toLocaleString('es-ES', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                id="btn-check-updates"
                type="button"
                disabled={
                  updater.status === 'checking' ||
                  updater.status === 'downloading' ||
                  updater.status === 'installing'
                }
                onClick={() => void updater.checkForUpdates(true)}
                className="btn-secondary flex items-center gap-2 px-3.5 py-2 text-[12.5px] disabled:opacity-60"
              >
                {updater.status === 'checking' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Buscar actualizaciones ahora
              </button>

              <button
                type="button"
                onClick={() => void tauriApi.openExternalUrl(GITHUB_RELEASES_URL)}
                className="inline-flex items-center gap-1.5 px-2 py-2 text-[12px] hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Ver versiones en GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <label
                className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="text-[12.5px] font-medium">
                    Buscar actualizaciones automáticamente al iniciar
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    Realiza una comprobación silenciosa pocos segundos después de abrir la aplicación sin bloquear tu trabajo.
                  </div>
                </div>
                <input
                  id="chk-auto-check-updates"
                  type="checkbox"
                  checked={draft.autoCheckUpdates}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoCheckUpdates: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-blue-500"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-opacity ${
                  draft.autoCheckUpdates ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
                }`}
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="text-[12.5px] font-medium">
                    Descargar e instalar automáticamente al iniciar
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    Solo se activa cuando no hay ningún icono abierto ni una conversión por lotes en curso.
                  </div>
                </div>
                <input
                  id="chk-auto-install-updates"
                  type="checkbox"
                  disabled={!draft.autoCheckUpdates}
                  checked={draft.autoInstallUpdates}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoInstallUpdates: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-blue-500 disabled:cursor-not-allowed"
                />
              </label>
            </div>
          </section>

          {/* Engine defaults */}
          <section className="studio-card space-y-4 p-5">
            <h2 className="text-[14px] font-semibold">Motor de conversión y exportación</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Algoritmo predeterminado
                </label>
                <select
                  value={draft.defaultAlgorithm}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      defaultAlgorithm: e.target.value as ResizeAlgorithm,
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-[12.5px]"
                >
                  <option value="lanczos">Lanczos (máxima nitidez)</option>
                  <option value="bicubic">Bicubic (Catmull-Rom)</option>
                  <option value="bilinear">Bilinear (Triangle)</option>
                  <option value="nearest">Nearest Neighbor</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Modo de ajuste predeterminado
                </label>
                <select
                  value={draft.defaultFitMode}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      defaultFitMode: e.target.value as FitMode,
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-[12.5px]"
                >
                  <option value="contain">Ajustar al lienzo</option>
                  <option value="cover">Rellenar el lienzo</option>
                  <option value="auto">Ajuste automático (recorte)</option>
                  <option value="stretch">Estirar</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Carpeta de salida predeterminada para lotes
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={draft.defaultOutputDir ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      defaultOutputDir: e.target.value || null,
                    }))
                  }
                  placeholder="Sin definir (se solicitará en cada lote)"
                  className="studio-input font-mono-num flex-1 px-3 py-2 text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => void handlePickDefaultDir()}
                  className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-[12px]"
                >
                  <FolderOutput className="h-4 w-4" />
                  Elegir
                </button>
              </div>
            </div>

            <label
              className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-[12.5px] font-medium">
                  Forzar compresión PNG en todas las capas ICO (modo compacto)
                </div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Desactivado (recomendado para Windows 10/11): guarda capas menores a 256 px en BMP/DIB de 32 bits con alfa y 256×256 en PNG para máxima nitidez en el escritorio. Actívalo solo para archivos más pequeños (web/favicon).
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.encodeAllAsPng}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, encodeAllAsPng: e.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-blue-500"
              />
            </label>

            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium">Caché de iconos de Windows</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Si reemplazaste un archivo .ico y el escritorio sigue mostrando la versión anterior borrosa, actualiza la caché del sistema.
                </div>
                {cacheNotice && (
                  <div className="mt-1 text-[11px]" style={{ color: 'var(--success)' }}>
                    {cacheNotice}
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={refreshingCache}
                onClick={() => void handleRefreshIconCache()}
                className="btn-secondary flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingCache ? 'animate-spin' : ''}`} />
                Refrescar caché de iconos de Windows
              </button>
            </div>

            <label
              className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-[12.5px] font-medium">Sobrescribir archivos existentes por defecto</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Si está desactivado, se añade numeración automática para evitar pérdidas accidentales.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.overwriteExistingFiles}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, overwriteExistingFiles: e.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-blue-500"
              />
            </label>

            <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-[13px] font-semibold">Nitidez y autocalibración</h3>

              <label
                className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="text-[12.5px] font-medium">
                    Autocalibrar automáticamente al importar una imagen
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    Analiza cada imagen o archivo ICNS y ajusta enfoque, firmeza de bordes, luz lineal y recorte óptico.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.autoCalibrateOnImport}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoCalibrateOnImport: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-blue-500"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span style={{ color: 'var(--text-secondary)' }}>Enfoque predeterminado</span>
                    <span className="font-mono-num font-medium">
                      {Math.round(draft.defaultSharpen * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="studio-slider"
                    min={0}
                    max={1}
                    step={0.01}
                    value={draft.defaultSharpen}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultSharpen: parseFloat(e.target.value),
                      }))
                    }
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span style={{ color: 'var(--text-secondary)' }}>Firmeza de bordes predeterminada</span>
                    <span className="font-mono-num font-medium">
                      {Math.round(draft.defaultEdgeCrispness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="studio-slider"
                    min={0}
                    max={1}
                    step={0.01}
                    value={draft.defaultEdgeCrispness}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultEdgeCrispness: parseFloat(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[12px]"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <span>Enfoque adaptativo (16–48 px)</span>
                  <input
                    type="checkbox"
                    checked={draft.defaultAdaptiveSharpen}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, defaultAdaptiveSharpen: e.target.checked }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>

                <label
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[12px]"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <span>Luz lineal progresiva</span>
                  <input
                    type="checkbox"
                    checked={draft.defaultLinearLight}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, defaultLinearLight: e.target.checked }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>
              </div>
            </div>
          </section>

          <ResolutionSelector
            selected={draft.defaultResolutions}
            onChange={(next) => setDraft((prev) => ({ ...prev, defaultResolutions: next }))}
          />

          {/* Official macOSicons integration */}
          <section className="studio-card space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h2 className="text-[14px] font-semibold">API oficial de macOSicons.com (opcional)</h2>
            </div>

            {apiStatus && (
              <div
                className="rounded-lg border p-3 text-[12px]"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--success)' }}>
                  <ShieldCheck className="h-4 w-4" />
                  API REST oficial verificada
                </div>
                <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                  {apiStatus.summary}
                </p>
                <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {apiStatus.freeTierNote}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                <KeyRound className="h-3.5 w-3.5" />
                Clave API personal (x-api-key)
              </label>
              <input
                type="password"
                value={draft.macosiconsApiKey ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    macosiconsApiKey: e.target.value || null,
                  }))
                }
                placeholder="Pega tu clave API de macosicons.com/developers…"
                className="studio-input font-mono-num w-full px-3 py-2 text-[12px]"
                autoComplete="off"
              />
              <div className="flex items-center justify-between pt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>No se almacenan credenciales de Apple. La app funciona 100 % offline.</span>
                <button
                  type="button"
                  onClick={() => void tauriApi.openExternalUrl('https://macosicons.com/developers')}
                  className="inline-flex items-center gap-1 hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Ir a developers
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
