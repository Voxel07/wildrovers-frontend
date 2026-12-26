import type { WrEvent } from '../types';
import { formatDate, formatDateTime, formatTime, toDate } from './dateFormat';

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

/**
 * Calendar days from one date to another, whatever the times: 23:00 today to 01:00 tomorrow is 1.
 * Rounded because a day has 23 or 25 hours when the clocks change.
 */
export function daysBetween(from: string | Date, to: string | Date): number {
  const start = new Date(from);
  const end = new Date(to);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

export const PAST_EVENT_HINT = 'Das Event ist vorbei – Teilnahmen ändern nur noch Vorstand und Admins über „Teilnehmer“.';

/** "05.03.2027" and "09:30 – 18:00 Uhr" (or "09:30 Uhr bis 06.03.2027, 18:00 Uhr"), shown apart in the timeline. */
export function eventDateParts(startDate: string | null | undefined, endDate: string | null | undefined) {
  const start = toDate(startDate);
  if (!start) return { dateTextOnly: startDate ?? '', timeTextOnly: '' };
  const dateTextOnly = formatDate(start);
  const end = toDate(endDate);
  let timeTextOnly = `${formatTime(start)} Uhr`;
  if (end && start.toDateString() === end.toDateString()) {
    timeTextOnly = `${formatTime(start)} – ${formatTime(end)} Uhr`;
  } else if (end) {
    timeTextOnly = `${formatTime(start)} Uhr bis ${formatDateTime(end)} Uhr`;
  }
  return { dateTextOnly, timeTextOnly };
}

export const ATTENDANCE_OPTIONS = [
  { status: 'YES', label: 'Zusagen', color: 'success' },
  { status: 'NO', label: 'Absagen', color: 'error' },
  { status: 'MAYBE', label: 'Vielleicht', color: 'warning' },
] as const;
