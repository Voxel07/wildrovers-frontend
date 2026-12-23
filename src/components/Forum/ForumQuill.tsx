import { forwardRef, useRef, useState, useEffect, useCallback, useMemo, useImperativeHandle, use, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import ReactQuill, { Quill } from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { Box } from '@mui/material';
import api, { extractErrorMessage, getErrorData } from '../../helper/api';
import { AlertsContext } from '../utils/AlertsManager';
import MentionSuggestions from './MentionSuggestions';
import useAuth from '../../context/useAuth';

type QuillEditor = ReturnType<ReactQuill['getEditor']>;
type QuillBlot = Parameters<QuillEditor['getIndex']>[0];

export interface ForumQuillProps {
  /** HTML content. */
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  /** Extra styles for the wrapping box. */
  style?: CSSProperties;
  height?: number | string;
  /** Grows with its content (text, pasted images) instead of scrolling inside a fixed height. */
  autoGrow?: boolean;
  /** Minimum height of the writing area in auto-grow mode. */
  minHeight?: number;
}

/** Methods reachable through a ref on ForumQuill. */
export interface ForumQuillHandle {
  getEditor: () => QuillEditor | undefined;
  focus: () => void;
  blur: () => void;
}

interface ResizeTarget {
  blot: QuillBlot;
  domNode: HTMLImageElement;
}

// Quill builds the toolbar itself, so its buttons get their tooltips after it is rendered.
const TOOLBAR_TOOLTIPS: ReadonlyArray<readonly [selector: string, label: string]> = [
  ['.ql-size .ql-picker-label', 'Schriftgröße'],
  ['button.ql-bold', 'Fett'],
  ['button.ql-italic', 'Kursiv'],
  ['button.ql-underline', 'Unterstrichen'],
  ['button.ql-strike', 'Durchgestrichen'],
  ['button.ql-blockquote', 'Zitat'],
  ['button.ql-list[value="ordered"]', 'Nummerierte Liste'],
  ['button.ql-list[value="bullet"]', 'Aufzählung'],
  ['button.ql-indent[value="-1"]', 'Einzug verringern'],
  ['button.ql-indent[value="+1"]', 'Einzug erhöhen'],
  ['button.ql-link', 'Link einfügen'],
  ['button.ql-image', 'Bild hochladen'],
  ['button.ql-table', 'Tabelle einfügen'],
  ['.ql-align .ql-picker-label', 'Ausrichtung'],
  ['.ql-color .ql-picker-label', 'Textfarbe'],
  ['.ql-background .ql-picker-label', 'Hintergrundfarbe'],
  ['button.ql-clean', 'Formatierung entfernen'],
];

// Match the server's maximum edge. Preserve other formats and use the original if
// decoding or encoding is unavailable, or produces a larger file.
const FORUM_PHOTO_MAX_EDGE = 2560;

async function resizeForumPhoto(file: File): Promise<Blob> {
  if (file.type !== 'image/jpeg' || typeof createImageBitmap !== 'function') return file;

  try {
    const image = await createImageBitmap(file);
    try {
      const edge = Math.max(image.width, image.height);
      if (edge <= FORUM_PHOTO_MAX_EDGE) return file;

      const canvas = document.createElement('canvas');
      const scale = FORUM_PHOTO_MAX_EDGE / edge;
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return file;

      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.84));
      return photo && photo.size < file.size ? photo : file;
    } finally {
      image.close();
    }
  } catch {
    return file;
  }
}

const ForumQuill = forwardRef<ForumQuillHandle, ForumQuillProps>(({ value, onChange, placeholder, style, height, autoGrow, minHeight = 150 }, ref) => {
  const alertsManagerRef = use(AlertsContext);
  const { auth } = useAuth();
  const quillRef = useRef<ReactQuill>(null);

  // Expose the underlying quill methods via forwarded ref
  useImperativeHandle(ref, () => ({
    getEditor: () => quillRef.current?.getEditor(),
    focus: () => quillRef.current?.focus(),
    blur: () => quillRef.current?.blur(),
  }));

  // Image resize state
  const [resizeTarget, setResizeTarget] = useState<ResizeTarget | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startWidth: 0 });
  const outlineRef = useRef<HTMLDivElement>(null);   // selection border DOM node
  const handleRef = useRef<HTMLDivElement>(null);    // drag handle DOM node
  const rafRef = useRef<number | null>(null);

  // Keep resize-handle position in sync with the image via rAF
  const syncHandlePos = useCallback(function sync() {
    if (!resizeTarget || !outlineRef.current || !handleRef.current) return;
    const rect = resizeTarget.domNode.getBoundingClientRect();
    outlineRef.current.style.top = `${rect.top}px`;
    outlineRef.current.style.left = `${rect.left}px`;
    outlineRef.current.style.width = `${rect.width}px`;
    outlineRef.current.style.height = `${rect.height}px`;
    handleRef.current.style.top = `${rect.bottom - handleRef.current.offsetHeight / 2}px`;
    handleRef.current.style.left = `${rect.right - handleRef.current.offsetWidth / 2}px`;
    rafRef.current = requestAnimationFrame(sync);
  }, [resizeTarget]);

  useEffect(() => {
    if (!resizeTarget) return;
    // Set initial position before first paint
    const rect = resizeTarget.domNode.getBoundingClientRect();
    if (outlineRef.current) {
      outlineRef.current.style.top = `${rect.top}px`;
      outlineRef.current.style.left = `${rect.left}px`;
      outlineRef.current.style.width = `${rect.width}px`;
      outlineRef.current.style.height = `${rect.height}px`;
    }
    if (handleRef.current) {
      handleRef.current.style.top = `${rect.bottom - handleRef.current.offsetHeight / 2}px`;
      handleRef.current.style.left = `${rect.right - handleRef.current.offsetWidth / 2}px`;
    }
    rafRef.current = requestAnimationFrame(syncHandlePos);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [resizeTarget, syncHandlePos]);

  // Commit image width through Quill's API so it persists in the document model
  const commitImageWidth = useCallback((pxWidth: number) => {
    if (!resizeTarget || !quillRef.current) return;
    const editor = quillRef.current.getEditor();
    try {
      const index = editor.getIndex(resizeTarget.blot);
      editor.formatText(index, 1, 'width', `${Math.round(Math.max(60, pxWidth))}px`);
    } catch (e) {
      console.error('Failed to format image width', e);
    }
  }, [resizeTarget]);

  // Drag handlers: pointer events, so the handle works with a finger as well as a mouse.
  const handleDragStart = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!resizeTarget) return;
    dragRef.current = {
      startX: e.clientX,
      startWidth: resizeTarget.domNode.getBoundingClientRect().width,
    };
    setIsDragging(true);
  }, [resizeTarget]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - dragRef.current.startX;
      commitImageWidth(dragRef.current.startWidth + dx);
    };
    const handleUp = () => setIsDragging(false);
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', handleUp);
    document.addEventListener('pointercancel', handleUp);
    return () => {
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', handleUp);
      document.removeEventListener('pointercancel', handleUp);
    };
  }, [isDragging, commitImageWidth]);

  /**
   * Uploads images one after the other and inserts them by URL, starting at the given position.
   * Used by the toolbar button and for dropped or pasted files, so all share the server's limits
   * and every image that fails is reported.
   */
  const uploadImages = useCallback(async (position: number, files: File[]) => {
    if (files.length > 1) alertsManagerRef.current?.showAlert('info', `${files.length} Bilder werden hochgeladen…`);
    let index = position;
    for (const file of files) {
      try {
        const formData = new FormData();
        formData.append('file', await resizeForumPhoto(file), file.name);
        const res = await api.post<{ url?: string; fullUrl?: string }>('/forum/img/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const url = res.data?.url;
        if (!url || !quillRef.current) continue;
        const editor = quillRef.current.getEditor();
        // The text may have become shorter during the upload.
        index = Math.min(index, editor.getLength() - 1);
        editor.insertEmbed(index, 'image', url, 'user');
        if (res.data?.fullUrl) editor.formatText(index, 1, 'link', res.data.fullUrl, 'user');
        index += 1;
        editor.setSelection(index);
      } catch (err) {
        console.error('Image upload failed', err);
        const reason = getErrorData(err) ? extractErrorMessage(err) : 'Bild konnte nicht hochgeladen werden';
        alertsManagerRef.current?.showAlert('error', files.length > 1 ? `${file.name}: ${reason}` : reason);
      }
    }
  }, [alertsManagerRef]);

  // Custom image handler: upload immediately, insert URL (avoids base64 in content)
  const imageHandler = useCallback(() => {
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');

    // The input is never added to the page: click() opens the file picker without it, and
    // nothing is left behind when the picker is cancelled.
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file || !quillRef.current) return;
      void uploadImages(quillRef.current.getEditor().getSelection(true).index, [file]);
    };

    input.click();
  }, [uploadImages]);

  // Click-to-select images for resize
  useEffect(() => {
    const quill = quillRef.current;
    if (!quill) return;
    const editor = quill.getEditor();

    const handleClick = (e: MouseEvent) => {
      const img = (e.target as Element | null)?.closest('img');
      if (!img) {
        setResizeTarget(null);
        return;
      }
      try {
        const blot = Quill.find(img);
        if (blot && !(blot instanceof Quill)) {
          setResizeTarget({ blot, domNode: img });
          e.stopPropagation();
        }
      } catch {
        setResizeTarget(null);
      }
    };

    // Click outside any image clears selection
    const handleOutside = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest('img')) setResizeTarget(null);
    };

    editor.root.addEventListener('click', handleClick);
    document.addEventListener('click', handleOutside);
    return () => {
      editor.root.removeEventListener('click', handleClick);
      document.removeEventListener('click', handleOutside);
    };
  }, []);

  const myModules = useMemo(() => {
    return {
      table: true, // Enables Quill's native table module
      // Dropped and pasted files. Quill's own handler would embed them in the text as base64. Types the
      // server cannot read are listed too: it answers with a message, Quill would just ignore them.
      uploader: {
        mimetypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif', 'image/heic', 'image/heif'],
        handler: (range: { index: number }, files: File[]) => { void uploadImages(range.index, files); },
      },
      toolbar: {
        container: [
          [{ size: ['huge', 'large', false, 'small'] }],
          ['bold', 'italic', 'underline', 'strike', 'blockquote'],
          [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
          ['link', 'image', 'table'], // Added table tool here
          [{ align: [false, 'center', 'right'] }],
          [{ color: [] }, { background: [] }],
          ['clean'],
        ],
        handlers: {
          image: imageHandler,
        },
      },
    };
  }, [imageHandler, uploadImages]);

  // ReactQuill (re)creates the editor and its toolbar when the modules change.
  useEffect(() => {
    const toolbar = quillRef.current?.getEditor().getModule('toolbar') as { container?: HTMLElement } | undefined;
    const container = toolbar?.container;
    if (!container) return;
    for (const [selector, label] of TOOLBAR_TOOLTIPS) {
      container.querySelectorAll(selector).forEach(el => {
        el.setAttribute('title', label);
        el.setAttribute('aria-label', label);
      });
    }
  }, [myModules]);

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: autoGrow ? 'auto' : height || '100%',
        // Editor look, the same everywhere the editor is used (new post, reply, editing).
        '& .ql-toolbar.ql-snow, & .ql-container.ql-snow': { borderColor: 'rgba(255, 255, 255, 0.12)' },
        '& .ql-editor img': { maxWidth: '100%', height: 'auto', cursor: 'pointer', transition: 'outline 0.15s' },
        '& .ql-editor img:hover': { outline: '2px solid rgba(255, 152, 0, 0.4)', outlineOffset: '2px' },
        '& .ql-editor.ql-blank::before': { color: 'rgba(255, 255, 255, 0.55)', fontStyle: 'italic' },
        ...(autoGrow && {
          '& .ql-container': { height: 'auto' },
          '& .ql-editor': { height: 'auto', minHeight, overflowY: 'visible' },
        }),
        ...style,
      }}
    >
      <ReactQuill
        ref={quillRef}
        theme="snow"
        modules={myModules}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ height: autoGrow ? 'auto' : '100%' }}
      />

      {/* @name suggestions (signed-in writers only: the list needs an account) */}
      {auth.user && <MentionSuggestions quillRef={quillRef} editorKey={myModules} />}

      {/* Image resize handles — fixed-position overlay, driven by rAF */}
      {resizeTarget && (
        <>
          <Box
            ref={outlineRef}
            sx={{
              position: 'fixed',
              border: '2px solid #ff9800',
              pointerEvents: 'none',
              zIndex: 1300,
              borderRadius: '2px',
            }}
          />
          <Box
            ref={handleRef}
            onPointerDown={handleDragStart}
            sx={{
              position: 'fixed',
              // Larger on touch screens, where a finger has to hit it.
              width: { xs: 24, sm: 16 },
              height: { xs: 24, sm: 16 },
              touchAction: 'none',
              bgcolor: '#ff9800',
              border: '2px solid #fff',
              cursor: 'nwse-resize',
              zIndex: 1301,
              boxShadow: '0 0 4px rgba(0,0,0,0.4)',
            }}
          />
        </>
      )}
    </Box>
  );
});
ForumQuill.displayName = 'ForumQuill';

export default ForumQuill;
