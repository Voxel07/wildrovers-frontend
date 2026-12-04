import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import Dialog from '@mui/material/Dialog';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import CloseIcon from '@mui/icons-material/Close';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import FitScreenIcon from '@mui/icons-material/FitScreen';

export interface ImageLightboxProps {
  /** Image to show; null closes the lightbox. */
  src: string | null;
  alt?: string;
  onClose: () => void;
}

/** Space kept free around the image when it is fitted to the screen. */
const PADDING = 24;
const ZOOM_STEP = 1.5;
/** Pointer travel (px) after which a press counts as panning, not as a click. */
const DRAG_THRESHOLD = 4;

interface Size { width: number; height: number }
/** Zoom anchor: a point of the image (fraction of its size) that stays under a viewport point. */
interface Anchor { fx: number; fy: number; vx: number; vy: number }

/**
 * Full-screen image viewer. The image is fitted to the screen first; when the file has more
 * pixels than fit, it can be zoomed up to its original size (buttons, click, mouse wheel, +/-)
 * and panned by dragging or scrolling.
 */
export default function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  const open = src !== null;
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const anchorRef = useRef<Anchor | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const [natural, setNatural] = useState<Size | null>(null);
  const [viewport, setViewport] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Start every image fitted and loading.
  useEffect(() => {
    setNatural(null);
    setZoom(1);
    setFailed(false);
  }, [src]);

  // Callback ref: the dialog content mounts after the open transition starts.
  const observerRef = useRef<ResizeObserver | null>(null);
  const setViewportNode = useCallback((node: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    viewportRef.current = node;
    if (!node) return;
    // Outer size: the scrollbars a zoomed image adds must not change the fitted size.
    const measure = () => setViewport({ width: node.offsetWidth, height: node.offsetHeight });
    measure();
    observerRef.current = new ResizeObserver(measure);
    observerRef.current.observe(node);
  }, []);
  useEffect(() => () => observerRef.current?.disconnect(), []);

  const fitScale = natural && viewport
    ? Math.min(1, (viewport.width - 2 * PADDING) / natural.width, (viewport.height - 2 * PADDING) / natural.height)
    : 1;
  // Zooming only makes sense while the original has more pixels than are shown.
  const maxZoom = fitScale > 0 ? Math.max(1, 1 / fitScale) : 1;
  const canZoom = maxZoom > 1.05;
  const shownZoom = Math.min(zoom, maxZoom);
  const width = natural ? Math.round(natural.width * fitScale * shownZoom) : undefined;
  const height = natural ? Math.round(natural.height * fitScale * shownZoom) : undefined;

  /** Changes the zoom, keeping the image point under (vx, vy) — default: the centre — in place. */
  const zoomTo = useCallback((next: number, vx?: number, vy?: number) => {
    const viewportNode = viewportRef.current;
    const img = imgRef.current;
    const target = Math.min(maxZoom, Math.max(1, next));
    if (viewportNode && img) {
      const viewRect = viewportNode.getBoundingClientRect();
      const imgRect = img.getBoundingClientRect();
      const ax = vx ?? viewRect.width / 2;
      const ay = vy ?? viewRect.height / 2;
      anchorRef.current = {
        fx: imgRect.width ? Math.min(1, Math.max(0, (viewRect.left + ax - imgRect.left) / imgRect.width)) : 0.5,
        fy: imgRect.height ? Math.min(1, Math.max(0, (viewRect.top + ay - imgRect.top) / imgRect.height)) : 0.5,
        vx: ax,
        vy: ay,
      };
    }
    setZoom(target);
  }, [maxZoom]);

  // Scroll so the anchored image point stays where it was before the zoom changed.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const viewportNode = viewportRef.current;
    const img = imgRef.current;
    anchorRef.current = null;
    if (!anchor || !viewportNode || !img) return;
    const viewRect = viewportNode.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    const imgLeft = imgRect.left - viewRect.left + viewportNode.scrollLeft;
    const imgTop = imgRect.top - viewRect.top + viewportNode.scrollTop;
    viewportNode.scrollLeft = imgLeft + anchor.fx * imgRect.width - anchor.vx;
    viewportNode.scrollTop = imgTop + anchor.fy * imgRect.height - anchor.vy;
  }, [shownZoom]);

  const viewportPoint = (e: { clientX: number; clientY: number }) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    return rect ? [e.clientX - rect.left, e.clientY - rect.top] as const : [undefined, undefined] as const;
  };

  const handleImageClick = (e: ReactMouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    if (suppressClickRef.current || !canZoom) return;
    const [vx, vy] = viewportPoint(e);
    zoomTo(shownZoom < maxZoom ? maxZoom : 1, vx, vy);
  };

  // Clicking the dark area around the image closes the viewer.
  const handleBackdropClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) return;
    if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.lightboxStage !== undefined) onClose();
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!canZoom || e.deltaY === 0) return;
    const [vx, vy] = viewportPoint(e);
    zoomTo(e.deltaY < 0 ? shownZoom * 1.2 : shownZoom / 1.2, vx, vy);
  };

  // Mouse drag pans a zoomed image; touch keeps the browser's own scrolling.
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    suppressClickRef.current = false;
    const node = viewportRef.current;
    if (e.pointerType !== 'mouse' || e.button !== 0 || !node) return;
    if (node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight) return;
    dragRef.current = { x: e.clientX, y: e.clientY, left: node.scrollLeft, top: node.scrollTop, moved: false };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const node = viewportRef.current;
    if (!drag || !node) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
      node.setPointerCapture(e.pointerId);
    }
    node.scrollLeft = drag.left - dx;
    node.scrollTop = drag.top - dy;
  };

  const endDrag = () => {
    if (dragRef.current?.moved) {
      // The click that follows a drag must neither zoom nor close.
      suppressClickRef.current = true;
      setDragging(false);
    }
    dragRef.current = null;
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!canZoom) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTo(shownZoom * ZOOM_STEP); }
    else if (e.key === '-') { e.preventDefault(); zoomTo(shownZoom / ZOOM_STEP); }
    else if (e.key === '0') { e.preventDefault(); zoomTo(1); }
  };

  const zoomed = shownZoom > 1.001;
  const percent = Math.round(fitScale * shownZoom * 100);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      aria-label={alt ? `Bildansicht: ${alt}` : 'Bildansicht'}
      onKeyDown={handleKeyDown}
      slotProps={{ paper: { sx: { bgcolor: 'rgba(0, 0, 0, 0.92)', backgroundImage: 'none' } } }}
    >
      {/* Controls */}
      <Box
        sx={{
          position: 'absolute', top: 8, right: 8, zIndex: 2,
          display: 'flex', alignItems: 'center', gap: 0.5,
          bgcolor: 'rgba(0, 0, 0, 0.55)', borderRadius: 2, px: 0.5, py: 0.25,
        }}
      >
        {canZoom && (
          <>
            <Tooltip title="Verkleinern (−)">
              <span>
                <IconButton aria-label="Verkleinern" onClick={() => zoomTo(shownZoom / ZOOM_STEP)} disabled={!zoomed} sx={{ color: 'common.white' }}>
                  <ZoomOutIcon />
                </IconButton>
              </span>
            </Tooltip>
            <Typography variant="body2" sx={{ color: 'common.white', minWidth: 44, textAlign: 'center' }} aria-live="polite">
              {percent}%
            </Typography>
            <Tooltip title="Vergrößern (+)">
              <span>
                <IconButton aria-label="Vergrößern" onClick={() => zoomTo(shownZoom * ZOOM_STEP)} disabled={shownZoom >= maxZoom - 0.001} sx={{ color: 'common.white' }}>
                  <ZoomInIcon />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Einpassen (0)">
              <span>
                <IconButton aria-label="Einpassen" onClick={() => zoomTo(1)} disabled={!zoomed} sx={{ color: 'common.white' }}>
                  <FitScreenIcon />
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}
        <Tooltip title="Schließen (Esc)">
          <IconButton aria-label="Schließen" onClick={onClose} sx={{ color: 'common.white' }}>
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Scrollable viewport; the stage centres the image while it is smaller than the screen. */}
      <Box
        ref={setViewportNode}
        onClick={handleBackdropClick}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        sx={{ position: 'absolute', inset: 0, overflow: 'auto', cursor: dragging ? 'grabbing' : 'default' }}
      >
        <Box
          data-lightbox-stage=""
          sx={{
            minWidth: '100%', minHeight: '100%', boxSizing: 'border-box', p: `${PADDING}px`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: width ? width + 2 * PADDING : undefined,
          }}
        >
          {src && !failed && (
            <img
              ref={imgRef}
              src={src}
              alt={alt || 'Bild'}
              draggable={false}
              onLoad={e => setNatural({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
              onError={() => setFailed(true)}
              onClick={handleImageClick}
              style={{
                display: 'block',
                flexShrink: 0,
                width,
                height,
                maxWidth: natural ? 'none' : '100%',
                visibility: natural ? 'visible' : 'hidden',
                cursor: dragging ? 'grabbing' : canZoom ? (shownZoom < maxZoom ? 'zoom-in' : 'zoom-out') : 'default',
                userSelect: 'none',
                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
              }}
            />
          )}
        </Box>
      </Box>

      {open && !natural && !failed && (
        <CircularProgress sx={{ position: 'absolute', top: '50%', left: '50%', mt: -2.5, ml: -2.5, pointerEvents: 'none' }} />
      )}
      {failed && (
        <Typography sx={{ position: 'absolute', top: '50%', width: '100%', textAlign: 'center', color: 'common.white', pointerEvents: 'none' }}>
          Bild konnte nicht geladen werden
        </Typography>
      )}
    </Dialog>
  );
}
