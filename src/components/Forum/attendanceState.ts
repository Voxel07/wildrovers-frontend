import type { AttendanceStatus, EventAttendance, WrEvent } from '../../types';

/** The event as it looks once the reader's answer is saved, to show it right away. */
export function withAttendance(event: WrEvent, userName: string | null, status: AttendanceStatus): WrEvent {
  const attendances: EventAttendance[] = [...(event.attendances || [])];
  const index = attendances.findIndex(a => a.userName === userName);
  if (index > -1) {
    attendances[index] = { ...attendances[index], status };
  } else if (!event.myAttendanceStatus) {
    attendances.push({ userName: userName ?? undefined, status });
  }
  // An answer without a findable entry (names are hidden from non-members) stays in the lists
  // as it was until the reload, rather than being counted twice.
  return {
    ...event,
    attendances,
    myAttendanceStatus: status,
    nonRespondents: (event.nonRespondents || []).filter(name => name !== userName),
  };
}
