import { useCallback, useEffect, useState } from 'react';
import { tauriApi } from '../services/tauriApi';
import type { HistoryEntry } from '../types';

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await tauriApi.getHistory();
      setEntries(list);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const removeItem = useCallback(async (id: string) => {
    const updated = await tauriApi.removeHistoryItem(id);
    setEntries(updated);
  }, []);

  const clearAll = useCallback(async () => {
    await tauriApi.clearAllHistory();
    setEntries([]);
  }, []);

  return {
    entries,
    loading,
    refresh,
    removeItem,
    clearAll,
  };
}
