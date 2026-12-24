import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderOutput,
  Globe,
  KeyRound,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { ResolutionSelector } from '../components/ResolutionSelector';
import { tauriApi } from '../services/tauriApi';
import type {
  AppSettings,
  FitMode,
  MacOsIconsCapabilityStatus,
  ResizeAlgorithm,
  ThemeMode,
} from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onError: (title: string, detail: string) => void;
}

export function SettingsPage({ settings, onSaveSettings, onError }: SettingsPageProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [apiStatus, setApiStatus] = useState<MacOsIconsCapabilityStatus | null>(null);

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
                <div className="text-[12.5px] font-medium">Codificar todas las capas ICO como PNG</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Recomendado para Windows 10 y Windows 11. Preserva canal alfa de 32 bits y máxima calidad.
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
