import type { TeamRulesVersion } from '../types';
import { toOutline } from './rulesOutline';
import { formatDate } from './dateFormat';

const PAGE_MARGIN = 20; // mm
const FOOTER_SPACE = 14; // mm kept free at the bottom for the footer
const INDENT_PER_LEVEL = 7; // mm for each sub-paragraph level
const PT_TO_MM = 0.3528;
const LINE_FACTOR = 1.35;

/** Builds the shown rules version as an A4 PDF and downloads it. */
export async function exportRulesPdf(version: TeamRulesVersion): Promise<void> {
  const doc = await buildRulesPdf(version);
  doc?.save(`Wild-Rovers-Regelwerk-Version-${version.versionNumber}.pdf`);
}

/**
 * The rules version as an A4 PDF. jsPDF is loaded only here, so the page itself stays small.
 * Uses the built-in Helvetica (covers German umlauts, ß, § and „“).
 */
export async function buildRulesPdf(version: TeamRulesVersion) {
  const content = version.content;
  if (!content) return null;
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  // Black and white only, so it prints the same on any printer.
  doc.setTextColor(0, 0, 0);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const bottom = pageHeight - PAGE_MARGIN - FOOTER_SPACE + 6;
  let y = PAGE_MARGIN;

  const lineHeight = (size: number) => size * PT_TO_MM * LINE_FACTOR;
  const newPage = () => { doc.addPage(); y = PAGE_MARGIN; };
  const ensureSpace = (height: number) => { if (y + height > bottom) newPage(); };

  /** Writes wrapped text; {@code keepWith} reserves room for what must follow on the same page. */
  const write = (text: string, opts: { size: number; bold?: boolean; indent?: number; after?: number; keepWith?: number }) => {
    const indent = opts.indent ?? 0;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size);
    const lines: string[] = doc.splitTextToSize(text, pageWidth - 2 * PAGE_MARGIN - indent);
    const lh = lineHeight(opts.size);
    // Headings and the first lines of a paragraph are not left alone at the bottom of a page.
    ensureSpace(Math.min(lines.length, 2) * lh + (opts.keepWith ?? 0));
    for (const line of lines) {
      ensureSpace(lh);
      doc.text(line, PAGE_MARGIN + indent, y, { baseline: 'top' });
      y += lh;
    }
    y += opts.after ?? 0;
  };

  const rule = () => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.2);
    doc.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y);
    y += 5;
  };

  // Title block
  write('Regeln & Satzung', { size: 22, bold: true, after: 1 });
  write('Wild Rovers Württemberg', { size: 12, bold: true, after: 3 });
  const from = formatDate(version.effectiveFrom);
  write(`Version ${version.versionNumber} · ${version.label}${from ? ` · gültig ab ${from}` : ''}`, { size: 10 });
  write(`Stand: ${formatDate(new Date())}`, { size: 10, after: 4 });
  rule();

  // General rules
  if (content.general?.length) {
    write('Allgemeine Infos', { size: 15, bold: true, after: 3, keepWith: 12 });
    for (const info of content.general) {
      write(info.title, { size: 11, bold: true, after: 1, keepWith: 8 });
      if (info.text) write(info.text, { size: 10, after: 4 });
    }
    y += 2;
    rule();
  }

  // Bylaws, numbered by order and level
  const bylaws = toOutline(content.bylaws);
  if (bylaws.length) {
    write('Das Regelwerk', { size: 15, bold: true, after: 3, keepWith: 12 });
    for (const bylaw of bylaws) {
      const indent = bylaw.level * INDENT_PER_LEVEL;
      write(`${bylaw.number} ${bylaw.title}`, {
        size: bylaw.level === 0 ? 12 : 11, bold: true,
        indent, after: 1.5, keepWith: 8,
      });
      bylaw.paragraphs.forEach((paragraph, i) => {
        write(paragraph, { size: 10, indent, after: i < bylaw.paragraphs.length - 1 ? 2 : 5 });
      });
      if (!bylaw.paragraphs.length) y += 3;
    }
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const footerY = pageHeight - PAGE_MARGIN + 6;
    doc.text(`Wild Rovers Württemberg · Regeln & Satzung · Version ${version.versionNumber}`, PAGE_MARGIN, footerY);
    doc.text(`Seite ${page} von ${pages}`, pageWidth - PAGE_MARGIN, footerY, { align: 'right' });
  }

  doc.setProperties({
    title: `Regeln & Satzung – Version ${version.versionNumber}`,
    subject: version.label,
    author: 'Wild Rovers Württemberg',
  });
  return doc;
}
