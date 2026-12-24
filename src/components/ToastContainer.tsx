import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success)' }} />
          ) : toast.kind === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--danger)' }} />
          ) : toast.kind === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--warning)' }} />
          ) : (
            <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          );

        return (
          <div
            key={toast.id}
            className="animate-fade-in pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3 shadow-lg"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-modal)',
            }}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {toast.title}
              </div>
              {toast.description && (
                <div
                  className="mt-0.5 break-words text-[11.5px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 transition-opacity hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Cerrar notificación"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
