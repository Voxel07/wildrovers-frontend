/**
 * One date and time notation for the whole app: dd.MM.yyyy and 24-hour HH:mm, in German.
 * Accepts epoch ms, Date or an ISO string (yyyy-MM-dd or yyyy-MM-ddTHH:mm[:ss]).
 */
type DateInput = number | Date | string | null | undefined;

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const secondsFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const weekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const longWeekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });

/** Parses the input; a date-only ISO string is a local day (not UTC midnight). */
export function toDate(value: DateInput): Date | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const date = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return new Date(value);
}

/** "05.03.2027"; empty for a missing or invalid value. */
export function formatDate(value: DateInput): string {
  const date = toDate(value);
  return date ? dateFmt.format(date) : '';
}

/** "09:30" (or "09:30:15" with seconds). */
export function formatTime(value: DateInput, withSeconds = false): string {
  const date = toDate(value);
  return date ? (withSeconds ? secondsFmt : timeFmt).format(date) : '';
}

/** "05.03.2027, 09:30". */
export function formatDateTime(value: DateInput, withSeconds = false): string {
  const date = toDate(value);
  return date ? `${dateFmt.format(date)}, ${formatTime(date, withSeconds)}` : '';
}

/**
 * An event's time span: "05.03.2027, 09:30 Uhr", "05.03.2027, 09:30 bis 18:00 Uhr" or
 * "05.03.2027, 09:30 Uhr bis 06.03.2027, 18:00 Uhr".
 */
export function formatEventRange(start: DateInput, end?: DateInput): string {
  const from = toDate(start);
  if (!from) return typeof start === 'string' ? start : '';
  const to = toDate(end);
  if (!to) return `${formatDateTime(from)} Uhr`;
  if (from.toDateString() === to.toDateString()) return `${formatDateTime(from)} bis ${formatTime(to)} Uhr`;
  return `${formatDateTime(from)} Uhr bis ${formatDateTime(to)} Uhr`;
}

/** "Fr., 05.03.2027", or with {@code long} "Freitag, 05.03.2027". */
export function formatWeekdayDate(value: DateInput, long = false): string {
  const date = toDate(value);
  return date ? `${(long ? longWeekdayFmt : weekdayFmt).format(date)}, ${dateFmt.format(date)}` : '';
}

/** Today's local calendar day as yyyy-MM-dd, the value of a date input. */
export const todayIso = () => new Date().toLocaleDateString('sv-SE');
