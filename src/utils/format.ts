export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDate(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

export function getFileName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

export function getFileStem(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export function getParentDir(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return idx > 0 ? filePath.slice(0, idx) : filePath;
}

export function extractErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    if ('message' in err && typeof err.message === 'string') {
      return err.message;
    }
    if ('error' in err && typeof err.error === 'string') {
      return err.error;
    }
  }
  return 'Ocurrió un error inesperado.';
}

export const SUPPORTED_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'svgz',
  'icns',
  'bmp',
  'tif',
  'tiff',
  'ico',
];

export function isSupportedFileName(name: string): boolean {
  const dot = name.lastIndexOf('.');
  if (dot === -1) return false;
  return SUPPORTED_EXTENSIONS.includes(name.slice(dot + 1).toLowerCase());
}

export function formatLabel(format: 'ico' | 'png' | 'pngTransparent'): string {
  switch (format) {
    case 'ico':
      return 'ICO multirresolución';
    case 'png':
      return 'PNG';
    case 'pngTransparent':
      return 'PNG transparente';
  }
}

export function algorithmLabel(algorithm: 'lanczos' | 'bicubic' | 'bilinear' | 'nearest'): string {
  switch (algorithm) {
    case 'lanczos':
      return 'Lanczos';
    case 'bicubic':
      return 'Bicubic';
    case 'bilinear':
      return 'Bilinear';
    case 'nearest':
      return 'Nearest Neighbor';
  }
}
