import { MAX_POLL_OPTIONS } from './pollDates';
import type { Poll } from '../types';

// Form model shared by all poll dialogs (new post, add to post, edit). Options carry a local
// `key` for React; `id` is the server id (null for new options).

export interface PollOptionForm {
  key: number;
  id: number | null;
  optionText: string;
  /** yyyy-MM-dd */
  optionDate: string | null;
  /** yyyy-MM-dd */
  optionEndDate: string | null;
  eventId: number | null;
  /** Optional http(s) link of this option, as typed. */
  link: string;
}

export interface PollForm {
  question: string;
  options: PollOptionForm[];
  allowMultiple: boolean;
  /** Most options per voter as typed; '' means no limit. Only used with allowMultiple. */
  maxVotes: string;
  anonymous: boolean;
  closingDate: string | null;
  link: string;
}

export interface PollPayload {
  question: string;
  allowMultiple: boolean;
  maxVotes: number | null;
  anonymous: boolean;
  closingDate: string | null;
  link: string | null;
  options: Array<{ id: number | null; optionText: string; optionDate: string | null; optionEndDate: string | null; link: string | null }>;
}

let nextOptionKey = 0;

const berlinDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', dateStyle: 'short' });

export function pollToday(): string {
  return berlinDate.format();
}

export function makePollOption(fields: Partial<Omit<PollOptionForm, 'key'>> = {}): PollOptionForm {
  return {
    key: nextOptionKey++,
    id: null,
    optionText: '',
    optionDate: null,
    optionEndDate: null,
    eventId: null,
    link: '',
    ...fields,
  };
}

export function createEmptyPoll(): PollForm {
  return {
    question: '',
    options: [makePollOption(), makePollOption()],
    allowMultiple: false,
    maxVotes: '',
    anonymous: false,
    closingDate: null,
    link: '',
  };
}

/** Form state for editing an existing poll from the server. */
export function pollFromServer(poll: Poll | null | undefined): PollForm {
  return {
    question: poll?.question || '',
    options: (poll?.options || []).map((o) => makePollOption({
      id: o.id,
      optionText: o.optionText || '',
      optionDate: o.optionDate || null,
      optionEndDate: o.optionEndDate || null,
      eventId: o.eventId || null,
      link: o.link ?? '',
    })),
    allowMultiple: Boolean(poll?.allowMultiple),
    maxVotes: poll?.maxVotes != null ? String(poll.maxVotes) : '',
    anonymous: Boolean(poll?.anonymous),
    closingDate: poll?.closingDate ?? null,
    link: poll?.link ?? '',
  };
}

/** Options that will be saved: those with text. */
export function filledOptions(poll: PollForm): PollOptionForm[] {
  return poll.options.filter((o) => o.optionText.trim() !== '');
}

/** Same limit as the backend (Polls.LINK_MAX_LENGTH). */
export const POLL_LINK_MAX_LENGTH = 2048;

/** The link as an http(s) URL, or null if it is not one. Also guards rendering against javascript: links. */
export function safePollLink(link: string | null | undefined): string | null {
  if (!link) return null;
  try {
    const url = new URL(link.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** A typed link as it is sent: null for none; spaces inside are escaped as browsers do. */
export function linkValue(link: string): string | null {
  return link.trim().replace(/\s/g, '%20') || null;
}

/** @returns an error message for the user, or null if the poll can be saved */
export function validatePoll(poll: PollForm): string | null {
  if (!poll.question.trim()) return 'Bitte gib eine Umfrage-Frage ein.';
  if (poll.closingDate !== null && (!poll.closingDate || poll.closingDate < pollToday())) {
    return 'Bitte wähle für das Abstimmungsende heute oder ein späteres Datum.';
  }
  // Leaving a saved option out of the request would delete it together with its votes.
  if (poll.options.some((o) => o.id != null && o.optionText.trim() === '')) {
    return 'Eine Option hat keinen Text mehr. Gib ihr einen oder entferne sie; dabei gehen ihre Stimmen verloren.';
  }
  const filled = filledOptions(poll);
  if (filled.length < 2) return 'Bitte gib mindestens 2 Optionen ein.';
  if (filled.length > MAX_POLL_OPTIONS) return `Eine Umfrage darf höchstens ${MAX_POLL_OPTIONS} Optionen haben.`;
  if (poll.allowMultiple && poll.maxVotes.trim() !== '') {
    const max = Number(poll.maxVotes);
    if (!Number.isInteger(max) || max < 2) return 'Bei Mehrfachauswahl müssen mindestens 2 Stimmen erlaubt sein.';
    if (max > filled.length) return 'Es können nicht mehr Stimmen erlaubt werden, als es Optionen gibt.';
  }
  const link = poll.link.trim();
  if (link && link.length > POLL_LINK_MAX_LENGTH) return `Der Link darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`;
  if (link && !safePollLink(link)) return 'Der Link muss mit http:// oder https:// beginnen.';
  for (const option of filled) {
    const optionLink = option.link.trim();
    if (!optionLink) continue;
    if (optionLink.length > POLL_LINK_MAX_LENGTH) return `Der Link einer Option darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`;
    if (!safePollLink(optionLink)) return `Der Link von „${option.optionText.trim()}“ muss mit http:// oder https:// beginnen.`;
  }
  return null;
}

/** Request body for /forum/poll/create and /forum/poll/update. */
export function toPollPayload(poll: PollForm): PollPayload {
  return {
    question: poll.question.trim(),
    allowMultiple: poll.allowMultiple,
    maxVotes: poll.allowMultiple && poll.maxVotes.trim() !== '' ? Number(poll.maxVotes) : null,
    anonymous: poll.anonymous,
    closingDate: poll.closingDate,
    link: linkValue(poll.link),
    options: filledOptions(poll).map((o) => ({
      id: o.id,
      optionText: o.optionText.trim(),
      optionDate: o.optionDate || null,
      optionEndDate: o.optionDate ? (o.optionEndDate || null) : null,
      link: linkValue(o.link),
    })),
  };
}
