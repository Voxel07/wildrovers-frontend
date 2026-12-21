/** Longest quoted text; longer texts are cut at a word and end with "…". */
const QUOTE_MAX_LENGTH = 400;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text of forum HTML: paragraphs and line breaks become spaces, images are left out. */
export function plainTextOf(html: string | null | undefined): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html.replace(/<(br|\/p|\/li|\/h[1-6]|\/blockquote|\/div)\b[^>]*>/gi, ' $&'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * A quote of a post or answer for the reply editor: who wrote it (as @mention, so they are
 * notified) and the start of the text, followed by an empty line to write in.
 */
export function quoteHtml(author: string | null | undefined, html: string | null | undefined): string {
  let text = plainTextOf(html);
  if (text.length > QUOTE_MAX_LENGTH) {
    const cut = text.lastIndexOf(' ', QUOTE_MAX_LENGTH);
    text = `${text.slice(0, cut > QUOTE_MAX_LENGTH / 2 ? cut : QUOTE_MAX_LENGTH)} …`;
  }
  const who = author && author !== 'deleted' ? `@${author} schrieb:` : 'Zitat:';
  return `<blockquote><strong>${escapeHtml(who)}</strong> ${escapeHtml(text)}</blockquote><p><br></p>`;
}

/**
 * Whether editor content is empty: no text and no image or table. Quill writes "<p><br></p>" for
 * an empty editor, and one more paragraph per Enter, so comparing with that string is not enough.
 */
export function isEmptyHtml(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<(img|iframe|video|table)\b/i.test(html)) return false;
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, '').trim() === '';
}
