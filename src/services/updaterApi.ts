import { getVersion } from '@tauri-apps/api/app';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type DownloadEvent, type Update } from '@tauri-apps/plugin-updater';
import { isTauriRuntime } from './tauriApi';

export const GITHUB_RELEASES_URL = 'https://github.com/sergioaldair21-design/wICOn/releases';
export const FALLBACK_APP_VERSION = '1.1.0';

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  finished: boolean;
}

export async function getAppVersion(): Promise<string> {
  if (!isTauriRuntime()) {
    return FALLBACK_APP_VERSION;
  }
  try {
    return await getVersion();
  } catch {
    return FALLBACK_APP_VERSION;
  }
}

export async function checkForAppUpdate(): Promise<Update | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return check({ timeout: 15000 });
}

export async function downloadAndInstallUpdate(
  update: Update,
  onProgress: (progress: UpdateDownloadProgress) => void,
): Promise<void> {
  let downloadedBytes = 0;
  let totalBytes: number | null = null;

  await update.downloadAndInstall(
    (event: DownloadEvent) => {
      switch (event.event) {
        case 'Started':
          totalBytes = event.data.contentLength ?? null;
          onProgress({ downloadedBytes, totalBytes, finished: false });
          break;
        case 'Progress':
          downloadedBytes += event.data.chunkLength;
          onProgress({ downloadedBytes, totalBytes, finished: false });
          break;
        case 'Finished':
          onProgress({
            downloadedBytes: totalBytes ?? downloadedBytes,
            totalBytes,
            finished: true,
          });
          break;
      }
    },
    { restartAfterInstall: true },
  );

  // On Windows passive NSIS/MSI install, Tauri exits automatically to run the installer.
  // Calling relaunch covers non-Windows platforms or cases where the process stays alive.
  await relaunch();
}

export function formatUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('network') ||
    lower.includes('dns') ||
    lower.includes('connect') ||
    lower.includes('failed to send request') ||
    lower.includes('offline')
  ) {
    return 'Sin conexión a internet o no se pudo contactar con GitHub Releases. Puedes seguir usando la aplicación normalmente.';
  }
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return 'La comprobación tardó demasiado en responder. Inténtalo de nuevo más tarde.';
  }
  if (lower.includes('404') || lower.includes('not found')) {
    return 'Todavía no hay una versión publicada con manifiesto de actualización (latest.json) en GitHub Releases.';
  }
  if (lower.includes('signature') || lower.includes('pubkey') || lower.includes('minisign')) {
    return 'La firma criptográfica de la actualización no es válida. Por seguridad, se canceló la instalación.';
  }
  return raw || 'No se pudo completar la comprobación de actualizaciones.';
}
