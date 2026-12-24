import { useState, type DragEvent } from 'react';
import { FolderOpen, Globe, ImagePlus, UploadCloud } from 'lucide-react';
import { isSupportedFileName } from '../utils/format';

interface DropZoneProps {
  onPickFile: () => void;
  onFileBytesDropped?: (fileName: string, bytes: Uint8Array) => void;
  onOpenMacOsIcons?: () => void;
  isLoading?: boolean;
  compact?: boolean;
}

const FORMAT_BADGES = ['ICNS', 'PNG', 'SVG', 'WEBP', 'JPG', 'BMP', 'TIFF'];

export function DropZone({
  onPickFile,
  onFileBytesDropped,
  onOpenMacOsIcons,
  isLoading = false,
  compact = false,
}: DropZoneProps) {
  const [hovering, setHovering] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setHovering(true);
  };

  const handleDragLeave = () => {
    setHovering(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setHovering(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !onFileBytesDropped) return;
    if (!isSupportedFileName(file.name)) return;
    const buffer = await file.arrayBuffer();
    onFileBytesDropped(file.name, new Uint8Array(buffer));
  };

  return (
    <div
      id="icon-dropzone"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`studio-card flex flex-col items-center justify-center border-2 border-dashed text-center transition-colors ${
        compact ? 'px-6 py-8' : 'px-10 py-14'
      }`}
      style={{
        borderColor: hovering ? 'var(--accent)' : 'var(--border-strong)',
        backgroundColor: hovering ? 'var(--accent-soft)' : 'var(--bg-surface)',
      }}
    >
      <div
        className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {hovering ? (
          <UploadCloud className="h-7 w-7" style={{ color: 'var(--accent)' }} />
        ) : (
          <ImagePlus className="h-7 w-7" style={{ color: 'var(--accent)' }} />
        )}
      </div>

      <h2 className="text-[18px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
        Arrastra un archivo o selecciónalo desde tu equipo
      </h2>
      <p className="mt-1.5 max-w-md text-[13px]" style={{ color: 'var(--text-secondary)' }}>
        Soporta archivos <strong className="font-medium">.icns</strong> de macOS (detecta todas sus
        capas y prioriza la mayor resolución), gráficos vectoriales SVG e imágenes rasterizadas.
        También puedes pegar con <span className="font-mono-num rounded border px-1 py-0.5 text-[11px]" style={{ borderColor: 'var(--border-strong)' }}>Ctrl+V</span>.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          id="btn-dropzone-pick"
          type="button"
          onClick={onPickFile}
          disabled={isLoading}
          className="btn-primary flex items-center gap-2 px-5 py-2.5 text-[13px]"
        >
          <FolderOpen className="h-4 w-4" />
          {isLoading ? 'Analizando imagen…' : 'Seleccionar archivo'}
        </button>

        {onOpenMacOsIcons && (
          <button
            id="btn-dropzone-macosicons"
            type="button"
            onClick={onOpenMacOsIcons}
            className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-[13px]"
          >
            <Globe className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Buscar en macOSicons
          </button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
        {FORMAT_BADGES.map((fmt) => (
          <span
            key={fmt}
            className="font-mono-num rounded-md border px-2 py-0.5 text-[10.5px] font-medium"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: fmt === 'ICNS' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {fmt}
          </span>
        ))}
      </div>
    </div>
  );
}
