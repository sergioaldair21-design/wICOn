import type { ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';
import { Sidebar } from '../components/Sidebar';
import type { NavPage, ThemeMode } from '../types';

interface AppLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMacOsIcons: () => void;
  historyCount: number;
  batchCount: number;
  hasActiveIcon: boolean;
  isDraggingFiles: boolean;
  appVersion: string;
  hasAvailableUpdate: boolean;
  topBanner?: ReactNode;
  children: ReactNode;
}

export function AppLayout({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenMacOsIcons,
  historyCount,
  batchCount,
  hasActiveIcon,
  isDraggingFiles,
  appVersion,
  hasAvailableUpdate,
  topBanner,
  children,
}: AppLayoutProps) {
  return (
    <div
      className="relative flex h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenMacOsIcons={onOpenMacOsIcons}
        historyCount={historyCount}
        batchCount={batchCount}
        hasActiveIcon={hasActiveIcon}
        appVersion={appVersion}
        hasAvailableUpdate={hasAvailableUpdate}
      />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {topBanner}
        {children}
      </main>

      {isDraggingFiles && (
        <div
          className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center backdrop-blur-sm"
          style={{ backgroundColor: 'rgba(11, 13, 17, 0.72)' }}
        >
          <div
            className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-12 py-10 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
            }}
          >
            <UploadCloud className="h-10 w-10" style={{ color: 'var(--accent)' }} />
            <div className="text-[17px] font-semibold">
              {activePage === 'batch'
                ? 'Suelta tus iconos para añadirlos al lote'
                : 'Suelta tu archivo para abrirlo en el conversor'}
            </div>
            <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
              Compatible con ICNS, PNG, SVG, WEBP, JPG, BMP y TIFF
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
