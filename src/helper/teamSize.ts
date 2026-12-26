import type { User } from '../types';

/** "12 Mitglieder und 1 Frischling (Anwärter)" for the entries of GET /user/members; null when there are none. */
export function describeTeamSize(members: Pick<User, 'role'>[]): string | null {
  const newcomers = members.filter((member) => member.role === 'Frischling').length;
  // Vorstand and Admin are members too.
  const full = members.length - newcomers;
  const parts = [
    full > 0 && `${full} ${full === 1 ? 'Mitglied' : 'Mitglieder'}`,
    newcomers > 0 && `${newcomers} ${newcomers === 1 ? 'Frischling' : 'Frischlinge'} (Anwärter)`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' und ') : null;
}
