import { useEffect, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { isTauriRuntime } from '../services/tauriApi';

/**
 * Subscribes to native Tauri 2 window drag-and-drop file events so real OS
 * file paths flow directly into Rust without duplicating large buffers in JS.
 */
export function useTauriFileDrop(onPathsDropped: (paths: string[]) => void) {
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let unlisten: (() => void) | undefined;
    let active = true;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (!active) return;
        const payload = event.payload;
        if (payload.type === 'enter' || payload.type === 'over') {
          setIsDragging(true);
        } else if (payload.type === 'drop') {
          setIsDragging(false);
          if (payload.paths && payload.paths.length > 0) {
            onPathsDropped(payload.paths);
          }
        } else {
          setIsDragging(false);
        }
      })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, [onPathsDropped]);

  return { isDragging };
}
