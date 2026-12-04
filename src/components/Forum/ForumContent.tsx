import { useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import DOMPurify from 'dompurify';
import { Box } from '@mui/material';
// Content styles only (lists, alignment, sizes, indents); no Quill JavaScript is loaded.
import 'react-quill-new/dist/quill.core.css';
import ImageLightbox from './ImageLightbox';

// Links in posts open in a new tab without giving the target page access to this one.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

const PURIFY_OPTIONS = {
  ADD_ATTR: ['target'],
  FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
};

/** Full-size variant of an uploaded forum image (signed URL or canonical path). */
const FORUM_FULL_IMAGE = /\/forum\/img\/[^/]+\/full\//;

/** The image a click is meant for: the image itself, or a link that only wraps an image. */
function clickedImage(target: EventTarget | null, root: Element): HTMLImageElement | null {
  if (!(target instanceof Element)) return null;
  const img = target.closest('img');
  if (img && root.contains(img)) return img;
  const link = target.closest('a');
  if (link && root.contains(link) && !link.textContent?.trim()) return link.querySelector('img');
  return null;
}

/**
 * Shows stored forum HTML (posts, answers, previews) as static markup. The backend already
 * sanitises it when it is saved; DOMPurify is a second layer in the browser. Rendering the
 * markup directly replaces one read-only Quill editor per post or answer.
 * Images open in a lightbox, showing the full-size upload when the image links to one.
 */
export default function ForumContent({ html, className }: { html?: string | null; className?: string }) {
  const clean = useMemo(() => DOMPurify.sanitize(html || '', PURIFY_OPTIONS), [html]);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  const handleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    // Modified clicks keep the browser's behaviour (e.g. Ctrl+click opens the link in a new tab).
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const img = clickedImage(e.target, e.currentTarget);
    if (!img) return;
    e.preventDefault();
    const link = img.closest('a');
    const full = link && FORUM_FULL_IMAGE.test(link.href) ? link.href : img.currentSrc || img.src;
    setLightbox({ src: full, alt: img.alt });
  };

  return (
    <Box
      className={['quill-viewer', className].filter(Boolean).join(' ')}
      onClick={handleClick}
      sx={{ '& .ql-editor img': { cursor: 'zoom-in' } }}
    >
      <div className="ql-container ql-snow">
        {/* eslint-disable-next-line react/no-danger -- sanitised above with DOMPurify */}
        <div className="ql-editor" dangerouslySetInnerHTML={{ __html: clean }} />
      </div>
      <ImageLightbox src={lightbox?.src ?? null} alt={lightbox?.alt} onClose={() => setLightbox(null)} />
    </Box>
  );
}
