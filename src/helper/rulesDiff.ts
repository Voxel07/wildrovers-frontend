import type { TeamRulesContent } from '../types';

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
  status: EntryStatus;
  /** Heading in the new version (old one for removed entries). */
  heading: string;
  /** Word diff of the heading (renamed sections). */
  headingParts: DiffPart[];
  /** Word diff of the text; bylaw paragraphs are joined with blank lines. */
  bodyParts: DiffPart[];
}

export interface RulesDiff {
  general: EntryDiff[];
  bylaws: EntryDiff[];
  /** Number of entries that were added, removed or changed. */
  changeCount: number;
}

/** "§3 Erwerb der Mitgliedschaft" → "§3": sections keep their number when they are renamed. */
const sectionKey = (heading: string) => /^§\s*\d+[a-z]?/i.exec(heading.trim())?.[0].replace(/\s+/g, '').toLowerCase()
  ?? heading.trim().toLowerCase();

interface Entry { heading: string; body: string }

/**
 * Compares two lists of entries. Entries are matched by key (the § number for bylaws, the title
 * for general rules); unmatched old entries are removed, unmatched new ones added. The result
 * follows the new order, with removed entries placed where they were.
 */
function compareEntries(oldEntries: Entry[], newEntries: Entry[], key: (heading: string) => string): EntryDiff[] {
  const oldByKey = new Map<string, Entry>();
  oldEntries.forEach(e => { if (!oldByKey.has(key(e.heading))) oldByKey.set(key(e.heading), e); });
  const newKeys = new Set(newEntries.map(e => key(e.heading)));
  const result: EntryDiff[] = [];
  // Removed entries that came before the first matched entry, then after each matched old entry.
  const removedAfter = new Map<string | null, Entry[]>();
  let previousOldKey: string | null = null;
  for (const entry of oldEntries) {
    const k = key(entry.heading);
    if (newKeys.has(k)) { previousOldKey = k; continue; }
    const list = removedAfter.get(previousOldKey) ?? [];
    list.push(entry);
    removedAfter.set(previousOldKey, list);
  }
  const pushRemoved = (afterKey: string | null) => {
    for (const entry of removedAfter.get(afterKey) ?? []) {
      result.push({
        status: 'removed',
        heading: entry.heading,
        headingParts: [{ type: 'removed', text: entry.heading }],
        bodyParts: entry.body ? [{ type: 'removed', text: entry.body }] : [],
      });
    }
    removedAfter.delete(afterKey);
  };
  pushRemoved(null);
  for (const entry of newEntries) {
    const k = key(entry.heading);
    const old = oldByKey.get(k);
    if (!old) {
      result.push({
        status: 'added',
        heading: entry.heading,
        headingParts: [{ type: 'added', text: entry.heading }],
        bodyParts: entry.body ? [{ type: 'added', text: entry.body }] : [],
      });
      continue;
    }
    const changed = old.heading !== entry.heading || old.body !== entry.body;
    result.push({
      status: changed ? 'changed' : 'unchanged',
      heading: entry.heading,
      headingParts: diffWords(old.heading, entry.heading),
      bodyParts: diffWords(old.body, entry.body),
    });
    pushRemoved(k);
  }
  // Removed entries whose predecessor moved or was removed as well.
  for (const afterKey of [...removedAfter.keys()]) pushRemoved(afterKey);
  return result;
}

/** Changes from {@code older} to {@code newer}. */
export function diffRules(older: TeamRulesContent, newer: TeamRulesContent): RulesDiff {
  const general = compareEntries(
    (older.general ?? []).map(r => ({ heading: r.title, body: r.text })),
    (newer.general ?? []).map(r => ({ heading: r.title, body: r.text })),
    (heading) => heading.trim().toLowerCase(),
  );
  const bylaws = compareEntries(
    (older.bylaws ?? []).map(b => ({ heading: b.section, body: (b.paragraphs ?? []).join('\n\n') })),
    (newer.bylaws ?? []).map(b => ({ heading: b.section, body: (b.paragraphs ?? []).join('\n\n') })),
    sectionKey,
  );
  const changeCount = [...general, ...bylaws].filter(e => e.status !== 'unchanged').length;
  return { general, bylaws, changeCount };
}
