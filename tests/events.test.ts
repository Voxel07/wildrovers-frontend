// Unit tests for the event countdown: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';

import { daysBetween, eventDateParts } from '../src/helper/events';

describe('daysBetween', () => {
  test('counts calendar days, not 24-hour spans', () => {
    expect(daysBetween('2026-12-22T00:00', '2026-12-22T18:00')).toBe(0);
    expect(daysBetween('2026-12-22T23:00', '2026-12-23T01:00')).toBe(1);
    expect(daysBetween('2026-12-22T10:00', '2026-12-23T22:00')).toBe(1);
    expect(daysBetween('2026-12-31T20:00', '2027-01-01T10:00')).toBe(1);
  });
  test('is not thrown off when the clocks change', () => {
    expect(daysBetween('2027-03-27T12:00', '2027-03-29T12:00')).toBe(2);
    expect(daysBetween('2027-10-30T12:00', '2027-11-01T12:00')).toBe(2);
  });
});

describe('eventDateParts', () => {
  test('splits day and time span', () => {
    expect(eventDateParts('2027-03-05T09:30:00', '2027-03-05T18:00:00'))
      .toEqual({ dateTextOnly: '05.03.2027', timeTextOnly: '09:30 – 18:00 Uhr' });
    expect(eventDateParts('2027-03-05T09:30:00', '2027-03-06T18:00:00').timeTextOnly)
      .toBe('09:30 Uhr bis 06.03.2027, 18:00 Uhr');
    expect(eventDateParts(null, null)).toEqual({ dateTextOnly: '', timeTextOnly: '' });
  });
});
