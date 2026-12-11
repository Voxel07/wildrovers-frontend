import type { WrEvent } from '../types';

/**
 * True once the event is over: the day it ends (or starts, without an end) lies before today.
 * Members can no longer answer it themselves then; Vorstand and Admin still change the
 * participants in the "Teilnehmer" dialog. Same rule as the backend (EventOrm#hasPassed).
 */
export function eventHasPassed(event: Pick<WrEvent, 'eventDate' | 'eventEndDate'>, now = new Date()): boolean {
  const last = event.eventEndDate || event.eventDate;
  if (!last) return false;
  const lastDay = new Date(last);
  lastDay.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return lastDay < today;
}

export const PAST_EVENT_HINT = 'Das Event ist vorbei – Teilnahmen ändern nur noch Vorstand und Admins über „Teilnehmer“.';
