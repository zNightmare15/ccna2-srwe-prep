import { useEffect, useId, useRef, useState } from 'react';
import { Maximize2, Minimize2, Sun, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageLightboxDialogProps {
  src: string | null;
  alt: string;
  onClose: () => void;
}

export function ImageLightboxDialog({ src, alt, onClose }: ImageLightboxDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState<number>(1);
  const [lightCanvas, setLightCanvas] = useState<boolean>(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (src) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [src]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      setZoom(1);
      onClose();
    };

    dialog.addEventListener('close', handleClose);

    // Fallback for browsers without native <dialog closedby="any"> support
    let handleFallbackClick: ((event: MouseEvent) => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleFallbackClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (isDialogContent) return;
        dialog.close();
      };
      dialog.addEventListener('click', handleFallbackClick);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (handleFallbackClick) {
        dialog.removeEventListener('click', handleFallbackClick);
      }
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className="lightbox-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="lightbox-shell">
        <header className="lightbox-header">
          <h1 id={titleId} className="lightbox-title">
            {alt || 'Network Topology / CLI Exhibit'}
          </h1>
          <div className="lightbox-controls">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setLightCanvas((v) => !v)}
              title="Toggle white diagram background"
              aria-label="Toggle white diagram background"
            >
              <Sun size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
              aria-label="Zoom out"
            >
              <ZoomOut size={18} />
            </button>
            <span className="zoom-pill">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
              aria-label="Zoom in"
            >
              <ZoomIn size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setZoom((z) => (z === 1 ? 1.75 : 1))}
              aria-label="Toggle fit or 175% zoom"
            >
              {zoom > 1 ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <form method="dialog">
              <button
                type="submit"
                value="close"
                autoFocus
                className="icon-btn close-btn"
                aria-label="Close exhibit viewer"
              >
                <X size={18} />
              </button>
            </form>
          </div>
        </header>

        <div className={`lightbox-viewport ${lightCanvas ? 'canvas-white' : 'canvas-dark'}`}>
          {src && (
            <img
              src={src}
              alt={alt || 'Cisco Network Exhibit'}
              style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              className="lightbox-img"
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
