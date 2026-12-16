import type { TeamRulesContent } from '../types';
import { toOutline } from './rulesOutline';

/** A run of words that is the same in both texts, only in the new one, or only in the old one. */
export interface DiffPart {
  type: 'same' | 'added' | 'removed';
  text: string;
}

/** Above this many words per side, a changed text is shown as removed + added instead of word by word. */
const MAX_DIFF_WORDS = 2500;

/**
 * Word-level difference of two texts (longest common subsequence over words and spaces).
 * Neighbouring parts of the same type are merged.
 */
export function diffWords(oldText: string, newText: string): DiffPart[] {
  if (oldText === newText) return oldText ? [{ type: 'same', text: oldText }] : [];
  const a = oldText.split(/(\s+)/).filter(Boolean);
  const b = newText.split(/(\s+)/).filter(Boolean);
  if (a.length > MAX_DIFF_WORDS || b.length > MAX_DIFF_WORDS) {
    return [
      ...(oldText ? [{ type: 'removed' as const, text: oldText }] : []),
      ...(newText ? [{ type: 'added' as const, text: newText }] : []),
    ];
  }
  // lcs[i][j]: length of the longest common subsequence of a[i..] and b[j..]
  const lcs: Uint16Array[] = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.type === type) last.text += text;
    else parts.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) { push('removed', a[i]); i++; }
    else { push('added', b[j]); j++; }
  }
  while (i < a.length) push('removed', a[i++]);
  while (j < b.length) push('added', b[j++]);
  return parts;
}

export type EntryStatus = 'unchanged' | 'changed' | 'added' | 'removed';

/** One general rule or bylaw section compared between two versions. */
export interface EntryDiff {
  /** Whether the text or heading changed; a new number alone leaves an entry 'unchanged'. */
  status: EntryStatus;
  /** Heading in the new version (old one for removed entries), with the number for bylaws. */
  heading: string;
  /** Word diff of the heading (renamed sections); a changed number shows as removed + added. */
  headingParts: DiffPart[];
  /** Word diff of the text; bylaw paragraphs are joined with blank lines. */
  bodyParts: DiffPart[];
  /** Bylaws: number in the new version (old one for removed entries). */
  number?: string;
  /** Bylaws: number in the old version, when the section was renumbered. */
  oldNumber?: string;
  /** Bylaws: 0 for §5, 1 for §5.1 … */
  level: number;
}

export interface RulesDiff {
  general: EntryDiff[];
  bylaws: EntryDiff[];
  /** Number of entries that were added, removed or changed. */
  changeCount: number;
  /** Number of sections that only got a new number. */
  renumberCount: number;
}

/** An entry is listed when "Nur Änderungen" is on: its text changed or it has a new number. */
export const isListedChange = (entry: EntryDiff) => entry.status !== 'unchanged' || entry.oldNumber != null;

interface Entry { id?: string; title: string; body: string; number?: string; level: number }

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Share of words (4+ letters) two texts have in common (Dice coefficient), 0…1. */
function similarity(a: string, b: string): number {
  const words = (text: string) => new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4));
  const wa = words(a);
  const wb = words(b);
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  wa.forEach(w => { if (wb.has(w)) common++; });
  return (2 * common) / (wa.size + wb.size);
}

/** Below this similarity, a renamed and rewritten entry counts as removed + added. */
const MIN_SIMILARITY = 0.55;

/**
 * Pairs old and new entries, old index → new index. In order of certainty: the same id, the same
 * title, the same text, then the most similar title and text. Numbers are never used, so a section
 * that moved keeps its identity.
 */
function matchEntries(oldEntries: Entry[], newEntries: Entry[]): Map<number, number> {
  const matched = new Map<number, number>();
  const usedNew = new Set<number>();
  const pair = (o: number, n: number) => { matched.set(o, n); usedNew.add(n); };
  const pass = (same: (o: Entry, n: Entry) => boolean) => {
    oldEntries.forEach((o, oi) => {
      if (matched.has(oi)) return;
      const ni = newEntries.findIndex((n, i) => !usedNew.has(i) && same(o, n));
      if (ni >= 0) pair(oi, ni);
    });
  };
  pass((o, n) => !!o.id && o.id === n.id);
  pass((o, n) => normalize(o.title) === normalize(n.title));
  pass((o, n) => !!o.body.trim() && normalize(o.body) === normalize(n.body));
  // Renamed and changed: best remaining pairs first.
  const candidates: Array<{ o: number; n: number; score: number }> = [];
  oldEntries.forEach((o, oi) => {
    if (matched.has(oi)) return;
    newEntries.forEach((n, ni) => {
      if (usedNew.has(ni)) return;
      const score = similarity(`${o.title} ${o.body}`, `${n.title} ${n.body}`);
      if (score >= MIN_SIMILARITY) candidates.push({ o: oi, n: ni, score });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) if (!matched.has(c.o) && !usedNew.has(c.n)) pair(c.o, c.n);
  return matched;
}

const fullHeading = (e: Entry) => (e.number ? `${e.number} ${e.title}` : e.title);

function headingDiff(old: Entry, entry: Entry): DiffPart[] {
  const titleParts = diffWords(old.title, entry.title);
  if (!entry.number) return titleParts;
  const numberParts: DiffPart[] = old.number === entry.number
    ? [{ type: 'same', text: entry.number }]
    : [...(old.number ? [{ type: 'removed' as const, text: old.number }] : []), { type: 'added', text: entry.number }];
  return [...numberParts, { type: 'same', text: ' ' }, ...titleParts];
}

/**
 * Compares two lists of entries. Unmatched old entries are removed, unmatched new ones added. The
 * result follows the new order, with removed entries placed where they were.
 */
function compareEntries(oldEntries: Entry[], newEntries: Entry[]): EntryDiff[] {
  const oldToNew = matchEntries(oldEntries, newEntries);
  const newToOld = new Map([...oldToNew].map(([o, n]) => [n, o]));
  const result: EntryDiff[] = [];
  // Removed entries that came before the first matched entry (-1), then after each matched old entry.
  const removedAfter = new Map<number, Entry[]>();
  let previousMatched = -1;
  oldEntries.forEach((entry, oi) => {
    if (oldToNew.has(oi)) { previousMatched = oi; return; }
    const list = removedAfter.get(previousMatched) ?? [];
    list.push(entry);
    removedAfter.set(previousMatched, list);
  });
  const pushRemoved = (after: number) => {
    for (const entry of removedAfter.get(after) ?? []) {
      result.push({
        status: 'removed',
        heading: fullHeading(entry),
        headingParts: [{ type: 'removed', text: fullHeading(entry) }],
        bodyParts: entry.body ? [{ type: 'removed', text: entry.body }] : [],
        number: entry.number,
        level: entry.level,
      });
    }
    removedAfter.delete(after);
  };
  pushRemoved(-1);
  newEntries.forEach((entry, ni) => {
    const oi = newToOld.get(ni);
    if (oi == null) {
      result.push({
        status: 'added',
        heading: fullHeading(entry),
        headingParts: [{ type: 'added', text: fullHeading(entry) }],
        bodyParts: entry.body ? [{ type: 'added', text: entry.body }] : [],
        number: entry.number,
        level: entry.level,
      });
      return;
    }
    const old = oldEntries[oi];
    const changed = old.title !== entry.title || old.body !== entry.body;
    result.push({
      status: changed ? 'changed' : 'unchanged',
      heading: fullHeading(entry),
      headingParts: headingDiff(old, entry),
      bodyParts: diffWords(old.body, entry.body),
      number: entry.number,
      oldNumber: old.number !== entry.number ? old.number : undefined,
      level: entry.level,
    });
    pushRemoved(oi);
  });
  // Removed entries whose predecessor moved or was removed as well.
  for (const after of [...removedAfter.keys()]) pushRemoved(after);
  return result;
}

const bylawEntries = (content: TeamRulesContent): Entry[] => toOutline(content.bylaws).map(b => ({
  id: b.id, title: b.title, body: b.paragraphs.join('\n\n'), number: b.number, level: b.level,
}));

/** Changes from {@code older} to {@code newer}. */
export function diffRules(older: TeamRulesContent, newer: TeamRulesContent): RulesDiff {
  const general = compareEntries(
    (older.general ?? []).map(r => ({ title: r.title, body: r.text, level: 0 })),
    (newer.general ?? []).map(r => ({ title: r.title, body: r.text, level: 0 })),
  );
  const bylaws = compareEntries(bylawEntries(older), bylawEntries(newer));
  const all = [...general, ...bylaws];
  const changeCount = all.filter(e => e.status !== 'unchanged').length;
  const renumberCount = all.filter(e => e.status === 'unchanged' && e.oldNumber != null).length;
  return { general, bylaws, changeCount, renumberCount };
}
