import { useCallback, useState } from 'react';
import { MacOsIconsModal } from './components/MacOsIconsModal';
import { ToastContainer } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { useBatchProcessor } from './hooks/useBatchProcessor';
import { useHistory } from './hooks/useHistory';
import { useIconWorkspace } from './hooks/useIconWorkspace';
import { useSettings } from './hooks/useSettings';
import { useTauriFileDrop } from './hooks/useTauriFileDrop';
import { useUpdater } from './hooks/useUpdater';
import { AppLayout } from './layouts/AppLayout';
import { BatchPage } from './pages/BatchPage';
import { ConverterPage } from './pages/ConverterPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { SettingsPage } from './pages/SettingsPage';
import type { NavPage, ToastMessage } from './types';
import { formatBytes, isSupportedFileName } from './utils/format';

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [macOsModalOpen, setMacOsModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (kind: ToastMessage['kind'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const onError = useCallback(
    (title: string, detail: string) => pushToast('error', title, detail),
    [pushToast],
  );
  const onInfo = useCallback(
    (title: string, detail?: string) => pushToast('info', title, detail),
    [pushToast],
  );

  const { settings, loaded: settingsLoaded, updateSettings, toggleTheme } = useSettings();
  const history = useHistory();

  const workspace = useIconWorkspace({
    settings,
    settingsLoaded,
    onExportSuccess: (result) => {
      pushToast(
        'success',
        'Icono exportado y validado',
        `${result.resolutionCount} ${result.resolutionCount === 1 ? 'capa' : 'capas'} · ${formatBytes(result.fileSizeBytes)}`,
      );
      void history.refresh();
    },
    onError,
    onInfo,
  });

  const batch = useBatchProcessor({
    settings,
    settingsLoaded,
    onComplete: (summary) => {
      if (summary.cancelled) {
        pushToast(
          'warning',
          'Conversión por lotes cancelada',
          `${summary.succeeded} completados, ${summary.failed} con error.`,
        );
      } else if (summary.failed > 0) {
        pushToast(
          'warning',
          'Lote finalizado con advertencias',
          `${summary.succeeded} exitosos, ${summary.failed} con error.`,
        );
      } else {
        pushToast(
          'success',
          'Lote completado',
          `${summary.succeeded} iconos exportados en ${summary.elapsedMs} ms.`,
        );
      }
      void history.refresh();
    },
    onError,
  });

  const updater = useUpdater({
    settings,
    settingsLoaded,
    canAutoInstall: workspace.sourceInfo === null && !batch.isRunning,
    onInfo,
    onError,
  });

  const handleGlobalDrop = useCallback(
    (paths: string[]) => {
      const supported = paths.filter((p) => isSupportedFileName(p));
      if (supported.length === 0) {
        pushToast(
          'warning',
          'Formato no compatible',
          'Arrastra archivos PNG, JPG, WEBP, SVG, ICNS, BMP o TIFF.',
        );
        return;
      }

      if (activePage === 'batch' || supported.length > 1) {
        batch.addPaths(supported);
        setActivePage('batch');
        pushToast(
          'info',
          `${supported.length} archivos añadidos al lote`,
          'Elige la carpeta de destino y pulsa Convertir.',
        );
      } else {
        void workspace.loadFromPath(supported[0]).then((ok) => {
          if (ok) setActivePage('converter');
        });
      }
    },
    [activePage, batch, workspace, pushToast],
  );

  const { isDragging } = useTauriFileDrop(handleGlobalDrop);

  const handleQuickImport = useCallback(async () => {
    const ok = await workspace.loadFromFileDialog();
    if (ok) setActivePage('converter');
  }, [workspace]);

  const handleSaveSettings = useCallback(
    async (next: typeof settings) => {
      const saved = await updateSettings(next);
      workspace.setSelectedResolutions(saved.defaultResolutions);
      batch.setResolutions(saved.defaultResolutions);
      pushToast('success', 'Configuración guardada');
    },
    [updateSettings, workspace, batch, pushToast],
  );

  return (
    <>
      <AppLayout
        activePage={activePage}
        onNavigate={setActivePage}
        theme={settings.theme}
        onToggleTheme={() => void toggleTheme()}
        onOpenMacOsIcons={() => setMacOsModalOpen(true)}
        historyCount={history.entries.length}
        batchCount={batch.queue.length}
        hasActiveIcon={workspace.sourceInfo !== null}
        isDraggingFiles={isDragging}
        appVersion={updater.appVersion}
        hasAvailableUpdate={updater.availableUpdate !== null}
        topBanner={
          <UpdateBanner
            updater={updater}
            onOpenSettings={() => setActivePage('settings')}
          />
        }
      >
        {activePage === 'home' && (
          <HomePage
            onNavigate={setActivePage}
            onQuickImport={() => void handleQuickImport()}
            onOpenMacOsIcons={() => setMacOsModalOpen(true)}
            recentHistory={history.entries}
          />
        )}

        {activePage === 'converter' && (
          <ConverterPage
            sourceInfo={workspace.sourceInfo}
            icnsInspection={workspace.icnsInspection}
            sourcePreviewUrl={workspace.sourcePreviewUrl}
            preview={workspace.preview}
            calibrationReport={workspace.calibrationReport}
            isCalibrating={workspace.isCalibrating}
            compareRaw={workspace.compareRaw}
            onToggleCompareRaw={() => workspace.setCompareRaw((prev) => !prev)}
            onAutoCalibrate={() => void workspace.runAutoCalibrate()}
            transform={workspace.transform}
            onChangeTransform={workspace.setTransform}
            onResetTransform={workspace.resetTransform}
            selectedResolutions={workspace.selectedResolutions}
            onChangeResolutions={workspace.setSelectedResolutions}
            exportFormat={workspace.exportFormat}
            onChangeExportFormat={workspace.setExportFormat}
            pngExportSize={workspace.pngExportSize}
            onChangePngExportSize={workspace.setPngExportSize}
            isLoadingSource={workspace.isLoadingSource}
            isRendering={workspace.isRendering}
            isExporting={workspace.isExporting}
            lastExport={workspace.lastExport}
            onPickFile={() => void workspace.loadFromFileDialog()}
            onLoadBytes={(name, bytes) => void workspace.loadFromBytes(name, bytes)}
            onSelectIcnsEntry={(idx) => void workspace.selectIcnsEntry(idx)}
            onClearFile={() => void workspace.clearSource()}
            onExport={() => void workspace.exportCurrent()}
            onOpenMacOsIcons={() => setMacOsModalOpen(true)}
          />
        )}

        {activePage === 'batch' && (
          <BatchPage
            queue={batch.queue}
            outputDir={batch.outputDir}
            onChangeOutputDir={batch.setOutputDir}
            exportFormat={batch.exportFormat}
            onChangeExportFormat={batch.setExportFormat}
            resolutions={batch.resolutions}
            onChangeResolutions={batch.setResolutions}
            transform={batch.transform}
            onChangeTransform={batch.setTransform}
            pngSize={batch.pngSize}
            onChangePngSize={batch.setPngSize}
            overwrite={batch.overwrite}
            onChangeOverwrite={batch.setOverwrite}
            autoCalibrate={batch.autoCalibrate}
            onChangeAutoCalibrate={batch.setAutoCalibrate}
            isRunning={batch.isRunning}
            completedCount={batch.completedCount}
            succeededCount={batch.succeededCount}
            failedCount={batch.failedCount}
            summary={batch.summary}
            onPickFiles={() => void batch.pickFiles()}
            onPickSourceFolder={() => void batch.pickSourceFolder()}
            onPickOutputDir={() => void batch.pickOutputDir()}
            onRemoveItem={batch.removeItem}
            onClearQueue={batch.clearQueue}
            onStartBatch={() => void batch.startBatch()}
            onCancelBatch={() => void batch.cancelBatch()}
          />
        )}

        {activePage === 'history' && (
          <HistoryPage
            entries={history.entries}
            loading={history.loading}
            onRefresh={() => void history.refresh()}
            onRemoveItem={(id) => void history.removeItem(id)}
            onClearAll={() => void history.clearAll()}
          />
        )}

        {activePage === 'settings' && (
          <SettingsPage
            settings={settings}
            updater={updater}
            onSaveSettings={handleSaveSettings}
            onError={onError}
          />
        )}
      </AppLayout>

      <MacOsIconsModal
        open={macOsModalOpen}
        onClose={() => setMacOsModalOpen(false)}
        onIconLoaded={(res) => {
          workspace.applyLoadedResponse(res);
          setActivePage('converter');
        }}
        onOpenSettings={() => setActivePage('settings')}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
