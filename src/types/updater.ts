export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'error'
  | 'unsupported';

export interface AvailableUpdateInfo {
  version: string;
  currentVersion: string;
  date?: string;
  body?: string;
}

export interface UpdaterState {
  appVersion: string;
  status: UpdaterStatus;
  availableUpdate: AvailableUpdateInfo | null;
  downloadedBytes: number;
  totalBytes: number | null;
  progressPct: number | null;
  lastCheckedAt: string | null;
  errorMessage: string | null;
  bannerDismissed: boolean;
  isDesktopRuntime: boolean;
}
