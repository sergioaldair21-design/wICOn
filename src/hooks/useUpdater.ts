import { useCallback, useEffect, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { isTauriRuntime } from '../services/tauriApi';
import {
  checkForAppUpdate,
  downloadAndInstallUpdate,
  FALLBACK_APP_VERSION,
  formatUpdaterError,
  getAppVersion,
} from '../services/updaterApi';
import type { AppSettings, AvailableUpdateInfo, UpdaterState } from '../types';

interface UseUpdaterOptions {
  settings: AppSettings;
  settingsLoaded: boolean;
  canAutoInstall: boolean;
  onInfo: (title: string, detail?: string) => void;
  onError: (title: string, detail: string) => void;
}

function toAvailableInfo(update: Update): AvailableUpdateInfo {
  return {
    version: update.version,
    currentVersion: update.currentVersion,
    date: update.date,
    body: update.body,
  };
}

export function useUpdater({
  settings,
  settingsLoaded,
  canAutoInstall,
  onInfo,
  onError,
}: UseUpdaterOptions) {
  const isDesktopRuntime = isTauriRuntime();
  const [state, setState] = useState<UpdaterState>({
    appVersion: FALLBACK_APP_VERSION,
    status: isDesktopRuntime ? 'idle' : 'unsupported',
    availableUpdate: null,
    downloadedBytes: 0,
    totalBytes: null,
    progressPct: null,
    lastCheckedAt: null,
    errorMessage: null,
    bannerDismissed: false,
    isDesktopRuntime,
  });

  const pendingUpdateRef = useRef<Update | null>(null);
  const startupCheckedRef = useRef(false);
  const busyRef = useRef(false);
  const canAutoInstallRef = useRef(canAutoInstall);
  const settingsRef = useRef(settings);

  useEffect(() => {
    canAutoInstallRef.current = canAutoInstall;
  }, [canAutoInstall]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const releasePendingUpdate = useCallback(() => {
    const prev = pendingUpdateRef.current;
    pendingUpdateRef.current = null;
    if (prev) {
      void prev.close().catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getAppVersion().then((ver) => {
      if (active) {
        setState((prev) => ({ ...prev, appVersion: ver }));
      }
    });
    return () => {
      active = false;
      releasePendingUpdate();
    };
  }, [releasePendingUpdate]);

  const downloadAndInstall = useCallback(async () => {
    const target = pendingUpdateRef.current;
    if (!target || busyRef.current) return;
    if (!isDesktopRuntime) {
      setState((prev) => ({ ...prev, status: 'unsupported' }));
      return;
    }

    busyRef.current = true;
    setState((prev) => ({
      ...prev,
      status: 'downloading',
      downloadedBytes: 0,
      totalBytes: null,
      progressPct: 0,
      errorMessage: null,
      bannerDismissed: false,
    }));

    try {
      await downloadAndInstallUpdate(target, ({ downloadedBytes, totalBytes, finished }) => {
        if (finished) {
          setState((prev) => ({
            ...prev,
            status: 'installing',
            downloadedBytes,
            totalBytes,
            progressPct: 100,
          }));
          return;
        }
        const pct =
          totalBytes && totalBytes > 0
            ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
        setState((prev) => ({
          ...prev,
          status: 'downloading',
          downloadedBytes,
          totalBytes,
          progressPct: pct,
        }));
      });
    } catch (err) {
      const msg = formatUpdaterError(err);
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: msg,
        progressPct: null,
      }));
      onError('No se pudo instalar la actualización', msg);
    } finally {
      busyRef.current = false;
    }
  }, [isDesktopRuntime, onError]);

  const checkForUpdates = useCallback(
    async (manual = true): Promise<void> => {
      if (busyRef.current) return;

      if (!isDesktopRuntime) {
        setState((prev) => ({
          ...prev,
          status: 'unsupported',
          errorMessage: null,
        }));
        if (manual) {
          onInfo(
            'Actualizaciones disponibles en escritorio',
            'Ejecuta la aplicación instalada en Windows para comprobar e instalar nuevas versiones.',
          );
        }
        return;
      }

      busyRef.current = true;
      setState((prev) => ({
        ...prev,
        status: 'checking',
        errorMessage: null,
      }));

      try {
        const update = await checkForAppUpdate();
        const checkedAt = new Date().toISOString();

        if (!update) {
          releasePendingUpdate();
          setState((prev) => ({
            ...prev,
            status: 'upToDate',
            availableUpdate: null,
            downloadedBytes: 0,
            totalBytes: null,
            progressPct: null,
            lastCheckedAt: checkedAt,
            errorMessage: null,
          }));
          if (manual) {
            onInfo('Aplicación actualizada', 'Ya tienes la última versión disponible.');
          }
          return;
        }

        releasePendingUpdate();
        pendingUpdateRef.current = update;
        const info = toAvailableInfo(update);

        setState((prev) => ({
          ...prev,
          status: 'available',
          availableUpdate: info,
          downloadedBytes: 0,
          totalBytes: null,
          progressPct: null,
          lastCheckedAt: checkedAt,
          errorMessage: null,
          bannerDismissed: false,
        }));

        const currentSettings = settingsRef.current;
        if (
          !manual &&
          currentSettings.autoCheckUpdates &&
          currentSettings.autoInstallUpdates &&
          canAutoInstallRef.current
        ) {
          busyRef.current = false;
          onInfo(
            `Actualizando a v${info.version}`,
            'Descargando e instalando automáticamente la nueva versión…',
          );
          await downloadAndInstall();
          return;
        }

        if (manual) {
          onInfo(
            `Nueva versión v${info.version} disponible`,
            'Puedes descargarla e instalarla desde el aviso superior o en Configuración.',
          );
        }
      } catch (err) {
        const msg = formatUpdaterError(err);
        if (manual) {
          setState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: msg,
            lastCheckedAt: new Date().toISOString(),
          }));
          onError('Error al buscar actualizaciones', msg);
        } else {
          // Stay silent on startup failure (e.g. offline mode) so local work is unaffected.
          setState((prev) => ({
            ...prev,
            status: 'idle',
            errorMessage: msg,
          }));
        }
      } finally {
        busyRef.current = false;
      }
    },
    [downloadAndInstall, isDesktopRuntime, onError, onInfo, releasePendingUpdate],
  );

  // One-time silent startup update check
  useEffect(() => {
    if (!settingsLoaded || startupCheckedRef.current) return;
    startupCheckedRef.current = true;

    if (!isDesktopRuntime || !settings.autoCheckUpdates) return;

    const timer = window.setTimeout(() => {
      void checkForUpdates(false);
    }, 2500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [checkForUpdates, isDesktopRuntime, settings.autoCheckUpdates, settingsLoaded]);

  const dismissBanner = useCallback(() => {
    setState((prev) => ({ ...prev, bannerDismissed: true }));
  }, []);

  const reopenBanner = useCallback(() => {
    setState((prev) => ({ ...prev, bannerDismissed: false }));
  }, []);

  return {
    ...state,
    checkForUpdates,
    downloadAndInstall,
    dismissBanner,
    reopenBanner,
  };
}

export type UseUpdaterReturn = ReturnType<typeof useUpdater>;
