import { useState } from 'react';
import { Clock, FolderOpen, RefreshCw, Search, Trash2 } from 'lucide-react';
import { tauriApi } from '../services/tauriApi';
import type { HistoryEntry } from '../types';
import {
  algorithmLabel,
  formatBytes,
  formatLabel,
  formatRelativeDate,
} from '../utils/format';

interface HistoryPageProps {
  entries: HistoryEntry[];
  loading: boolean;
  onRefresh: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPage({
  entries,
  loading,
  onRefresh,
  onRemoveItem,
  onClearAll,
}: HistoryPageProps) {
  const [filter, setFilter] = useState('');

  const filtered = entries.filter((e) => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    return (
      e.sourceName.toLowerCase().includes(q) ||
      e.outputPath.toLowerCase().includes(q) ||
      formatLabel(e.format).toLowerCase().includes(q)
    );
  });

  return (
    <div className="animate-fade-in flex flex-1 flex-col overflow-hidden">
      <header
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight">Historial de conversiones</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Registro local persistente de todos los archivos exportados
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Vaciar historial
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-5xl space-y-4">
          {entries.length > 0 && (
            <div className="relative max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filtrar por nombre o ruta…"
                className="studio-input w-full py-2 pl-9 pr-3 text-[12.5px]"
              />
            </div>
          )}

          <div className="studio-card overflow-hidden">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <Clock className="h-8 w-8" style={{ color: 'var(--text-muted)' }} />
                <div className="text-[14px] font-medium">
                  {entries.length === 0 ? 'Sin conversiones registradas' : 'Sin coincidencias'}
                </div>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {entries.length === 0
                    ? 'Cuando exportes iconos o ejecutes un lote, aparecerán aquí.'
                    : 'Prueba con otro término de búsqueda.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12.5px]">
                  <thead>
                    <tr
                      className="border-b text-[11px] uppercase tracking-wider"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                        backgroundColor: 'var(--bg-surface-elevated)',
                      }}
                    >
                      <th className="px-4 py-2.5 font-medium">Origen</th>
                      <th className="px-4 py-2.5 font-medium">Formato</th>
                      <th className="px-4 py-2.5 font-medium">Resoluciones</th>
                      <th className="px-4 py-2.5 font-medium">Algoritmo</th>
                      <th className="px-4 py-2.5 font-medium">Peso</th>
                      <th className="px-4 py-2.5 font-medium">Fecha</th>
                      <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {filtered.map((entry) => (
                      <tr key={entry.id} style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="max-w-[240px] px-4 py-3">
                          <div className="truncate font-medium">{entry.sourceName}</div>
                          <div
                            className="selectable truncate font-mono-num text-[10.5px]"
                            style={{ color: 'var(--text-muted)' }}
                            title={entry.outputPath}
                          >
                            {entry.outputPath}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className="rounded px-2 py-0.5 text-[11px] font-medium"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {formatLabel(entry.format)}
                          </span>
                        </td>
                        <td className="font-mono-num whitespace-nowrap px-4 py-3 text-[11.5px]">
                          {entry.resolutions.length} ({entry.resolutions.join(', ')})
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {algorithmLabel(entry.algorithm)}
                        </td>
                        <td className="font-mono-num whitespace-nowrap px-4 py-3">
                          {formatBytes(entry.fileSizeBytes)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {formatRelativeDate(entry.timestamp)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void tauriApi.revealFile(entry.outputPath)}
                              className="btn-secondary p-1.5"
                              title="Mostrar archivo en carpeta"
                              aria-label="Mostrar archivo en carpeta"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(entry.id)}
                              className="btn-secondary p-1.5"
                              style={{ color: 'var(--danger)' }}
                              title="Eliminar entrada"
                              aria-label="Eliminar entrada"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
