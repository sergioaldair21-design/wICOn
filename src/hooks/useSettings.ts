import { useCallback, useEffect, useState } from 'react';
import { tauriApi } from '../services/tauriApi';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../types';

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    tauriApi
      .getSettings()
      .then((res) => {
        if (!active) return;
        if (res) {
          setSettings(res);
          document.documentElement.setAttribute('data-theme', res.theme);
        } else {
          document.documentElement.setAttribute('data-theme', DEFAULT_APP_SETTINGS.theme);
        }
      })
      .catch(() => {
        if (active) {
          document.documentElement.setAttribute('data-theme', DEFAULT_APP_SETTINGS.theme);
        }
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback(async (next: AppSettings): Promise<AppSettings> => {
    setSettings(next);
    document.documentElement.setAttribute('data-theme', next.theme);
    try {
      const saved = await tauriApi.updateSettings(next);
      setSettings(saved);
      document.documentElement.setAttribute('data-theme', saved.theme);
      return saved;
    } catch {
      return next;
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    await updateSettings({ ...settings, theme: nextTheme });
  }, [settings, updateSettings]);

  return {
    settings,
    loaded,
    updateSettings,
    toggleTheme,
  };
}
