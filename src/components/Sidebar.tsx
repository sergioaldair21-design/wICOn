import {
  Clock,
  Globe,
  Home,
  Layers,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { NavPage, ThemeMode } from '../types';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMacOsIcons: () => void;
  historyCount: number;
  batchCount: number;
  hasActiveIcon: boolean;
  appVersion: string;
  hasAvailableUpdate: boolean;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'converter', label: 'Convertir icono', icon: Sparkles },
  { id: 'batch', label: 'Conversión por lotes', icon: Layers },
  { id: 'history', label: 'Historial', icon: Clock },
  { id: 'settings', label: 'Configuración', icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenMacOsIcons,
  historyCount,
  batchCount,
  hasActiveIcon,
  appVersion,
  hasAvailableUpdate,
}: SidebarProps) {
  return (
    <aside
      className="flex h-full w-[238px] shrink-0 flex-col border-r"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-4 pb-4 pt-5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
          style={{
            background: 'linear-gradient(145deg, #2563eb 0%, #1d4ed8 100%)',
            borderColor: 'rgba(147, 197, 253, 0.35)',
          }}
        >
          <div className="grid grid-cols-2 gap-[2px]">
            <span className="h-[7px] w-[7px] rounded-[2px] bg-blue-100" />
            <span className="h-[7px] w-[7px] rounded-[2px] bg-blue-200/90" />
            <span className="h-[7px] w-[7px] rounded-[2px] bg-blue-200/90" />
            <span className="h-[7px] w-[7px] rounded-[2px] bg-white/85" />
          </div>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Windows Icon Studio
          </div>
          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Motor Rust · v{appVersion}
          </div>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav className="flex flex-1 flex-col gap-1 px-2.5 pt-2" aria-label="Navegación principal">
        <div
          className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em]"
          style={{ color: 'var(--text-muted)' }}
        >
          Estudio
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--bg-active)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {isActive && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <Icon
                className="h-4 w-4 shrink-0 transition-colors"
                style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {item.id === 'converter' && hasActiveIcon && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'var(--success)' }}
                  title="Icono cargado"
                />
              )}
              {item.id === 'batch' && batchCount > 0 && (
                <span
                  className="font-mono-num rounded px-1.5 py-0.5 text-[10.5px] font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {batchCount}
                </span>
              )}
              {item.id === 'history' && historyCount > 0 && (
                <span
                  className="font-mono-num text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {historyCount}
                </span>
              )}
              {item.id === 'settings' && hasAvailableUpdate && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                  title="Nueva actualización disponible"
                />
              )}
            </button>
          );
        })}

        <div className="mt-5 px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
          Biblioteca
        </div>
        <button
          id="btn-open-macosicons"
          type="button"
          onClick={onOpenMacOsIcons}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors hover:opacity-100"
          style={{
            backgroundColor: 'transparent',
            color: 'var(--text-secondary)',
          }}
        >
          <Globe className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="flex-1 truncate">macOSicons.com</span>
        </button>
      </nav>

      {/* Footer status & theme toggle */}
      <div
        className="border-t p-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="mb-2.5 flex items-center justify-between rounded-lg px-2.5 py-2 text-[11.5px]"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
        >
          <span className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--success)' }} />
            Procesamiento local
          </span>
          <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            PNG-ICO
          </span>
        </div>

        <button
          id="btn-toggle-theme"
          type="button"
          onClick={onToggleTheme}
          className="btn-secondary flex w-full items-center justify-between px-3 py-1.5 text-[12.5px]"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Modo oscuro' : 'Modo claro'}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Cambiar
          </span>
        </button>
      </div>
    </aside>
  );
}
