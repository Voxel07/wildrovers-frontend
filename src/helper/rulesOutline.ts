import type { TeamRulesBylaw } from '../types';

/** Deepest sub-paragraph level: 0 = §5, 1 = §5.1, 2 = §5.1.1. */
export const MAX_BYLAW_LEVEL = 2;

/** A bylaw section as shown: its number comes from its place in the list, not from the stored text. */
export interface OutlineBylaw {
  /** Stable id that keeps the section recognisable across versions; missing on old versions. */
  id?: string;
  /** Heading without the number, e.g. "Erwerb der Mitgliedschaft". */
  title: string;
  level: number;
  paragraphs: string[];
  /** "§3" or "§3.1" */
  number: string;
}

/** Leading "§18", "§ 5.1" or "§3a" of a heading as stored by versions before automatic numbering. */
const LEGACY_NUMBER = /^§\s*\d+(?:\.\d+)*[a-z]?\b\.?\s*/i;

/** "§18 Beschluss und Inkrafttreten" → "Beschluss und Inkrafttreten"; titles without a number stay. */
export function stripSectionNumber(heading: string): string {
  const trimmed = (heading ?? '').trim();
  const stripped = trimmed.replace(LEGACY_NUMBER, '').trim();
  return stripped || trimmed;
}

/** Levels as they can be shown: the first entry is a main section, and no entry skips a level. */
export function clampLevels(levels: number[]): number[] {
  const result: number[] = [];
  levels.forEach((raw, i) => {
    const level = Math.max(0, Math.min(MAX_BYLAW_LEVEL, Math.floor(Number(raw) || 0)));
    result.push(i === 0 ? 0 : Math.min(level, result[i - 1] + 1));
  });
  return result;
}

/** Numbers for entries in this order and at these levels: [0, 1, 1, 0] → §1, §1.1, §1.2, §2. */
export function sectionNumbers(levels: number[]): string[] {
  const counters: number[] = [];
  return clampLevels(levels).map(level => {
    counters.length = level + 1;
    counters[level] = (counters[level] ?? 0) + 1;
    for (let l = 0; l < level; l++) counters[l] ??= 1;
    return `§${counters.join('.')}`;
  });
}

/** The stored bylaws with their numbers; old versions' "§N" prefixes are dropped from the titles. */
export function toOutline(bylaws: TeamRulesBylaw[] | undefined): OutlineBylaw[] {
  const list = bylaws ?? [];
  const levels = clampLevels(list.map(b => b.level ?? 0));
  const numbers = sectionNumbers(levels);
  return list.map((b, i) => ({
    id: b.id ?? undefined,
    title: stripSectionNumber(b.section),
    level: levels[i],
    paragraphs: b.paragraphs ?? [],
    number: numbers[i],
  }));
}

/** A new id for a bylaw section. */
export function newBylawId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** End (exclusive) of the block of entry {@code index}: the entry and the sub-paragraphs below it. */
export function blockEnd(levels: number[], index: number): number {
  let end = index + 1;
  while (end < levels.length && levels[end] > levels[index]) end++;
  return end;
}

/** Start of the previous entry on the same level under the same parent, or -1. */
function previousSibling(levels: number[], index: number): number {
  for (let i = index - 1; i >= 0; i--) {
    if (levels[i] === levels[index]) return i;
    if (levels[i] < levels[index]) return -1;
  }
  return -1;
}

export const canMoveUp = (levels: number[], index: number) => previousSibling(levels, index) >= 0;
export const canMoveDown = (levels: number[], index: number) => {
  const end = blockEnd(levels, index);
  return end < levels.length && levels[end] === levels[index];
};

/** Moves an entry with its sub-paragraphs past the previous (-1) or next (+1) entry on its level. */
export function moveBlock<T extends { level: number }>(rows: T[], index: number, delta: -1 | 1): T[] {
  const levels = rows.map(r => r.level);
  if (delta < 0) {
    const previous = previousSibling(levels, index);
    if (previous < 0) return rows;
    const end = blockEnd(levels, index);
    return [...rows.slice(0, previous), ...rows.slice(index, end), ...rows.slice(previous, index), ...rows.slice(end)];
  }
  if (!canMoveDown(levels, index)) return rows;
  const end = blockEnd(levels, index);
  const nextEnd = blockEnd(levels, end);
  return [...rows.slice(0, index), ...rows.slice(end, nextEnd), ...rows.slice(index, end), ...rows.slice(nextEnd)];
}

/** An entry can become a sub-paragraph of the entry above it (with its own sub-paragraphs). */
export function canIndent(levels: number[], index: number): boolean {
  if (index === 0 || levels[index] > levels[index - 1]) return false;
  const end = blockEnd(levels, index);
  return levels.slice(index, end).every(l => l < MAX_BYLAW_LEVEL);
}

export const canOutdent = (levels: number[], index: number) => levels[index] > 0;

/** Changes the level of an entry and its sub-paragraphs by {@code delta}. */
export function shiftBlock<T extends { level: number }>(rows: T[], index: number, delta: -1 | 1): T[] {
  const levels = rows.map(r => r.level);
  if (delta > 0 ? !canIndent(levels, index) : !canOutdent(levels, index)) return rows;
  const end = blockEnd(levels, index);
  return rows.map((r, i) => (i >= index && i < end ? { ...r, level: r.level + delta } : r));
}
