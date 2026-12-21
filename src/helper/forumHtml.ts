/**
 * Quill 2 writes every space as &nbsp; (getSemanticHTML), so stored text could never wrap and a
 * long paragraph widened the page on phones. A run of n no-break spaces becomes one normal
 * space followed by n-1 no-break spaces: words wrap again, deliberate double spaces stay.
 */
export function breakableSpaces(html: string): string {
  return html.replace(/(?:&nbsp;|\u00a0)+/g, run => ' ' + '&nbsp;'.repeat(run.split(/&nbsp;|\u00a0/).length - 2));
}
