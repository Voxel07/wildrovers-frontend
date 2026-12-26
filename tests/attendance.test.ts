// The optimistic RSVP on the event card of a forum post.
import { describe, expect, test } from 'bun:test';

import { withAttendance } from '../src/components/Forum/attendanceState';
import type { WrEvent } from '../src/types';

const event = (extra: Partial<WrEvent>) => ({ id: 1, title: 'Spiel', eventDate: '2027-01-01T10:00', ...extra }) as WrEvent;
const answers = (e: WrEvent) => e.attendances?.map(a => `${a.userName} ${a.status}`);

describe('withAttendance', () => {
  test('a first answer is added and leaves the pending list', () => {
    const result = withAttendance(event({ attendances: [], nonRespondents: ['Anna', 'Ben'] }), 'Anna', 'YES');
    expect(answers(result)).toEqual(['Anna YES']);
    expect(result.myAttendanceStatus).toBe('YES');
    expect(result.nonRespondents).toEqual(['Ben']);
  });
  test('a changed answer replaces the own entry', () => {
    const before = event({ attendances: [{ userName: 'Anna', status: 'YES' }], myAttendanceStatus: 'YES' });
    expect(answers(withAttendance(before, 'Anna', 'NO'))).toEqual(['Anna NO']);
  });
  test('with hidden names a changed answer is not counted twice', () => {
    const before = event({ attendances: [{ userName: 'Anonym', status: 'YES' }], myAttendanceStatus: 'YES' });
    const result = withAttendance(before, 'Gast', 'NO');
    expect(answers(result)).toEqual(['Anonym YES']);
    expect(result.myAttendanceStatus).toBe('NO');
  });
});
