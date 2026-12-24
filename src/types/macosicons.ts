export interface MacOsIconHit {
  appName: string;
  lowResPngUrl: string | null;
  icnsUrl: string | null;
  iosUrl: string | null;
  category: string | null;
  credit: string | null;
  creditUrl: string | null;
  downloads: number | null;
}

export interface MacOsIconsSearchResult {
  hits: MacOsIconHit[];
  query: string;
  totalHits: number;
  page: number;
  totalPages: number;
}

export interface MacOsIconsCapabilityStatus {
  hasOfficialApi: boolean;
  apiKeyConfigured: boolean;
  endpoint: string;
  developersUrl: string;
  browseUrl: string;
  offlineCapable: boolean;
  summary: string;
  freeTierNote: string;
}
