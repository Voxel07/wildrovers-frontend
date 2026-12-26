import { formatDate, formatDateTime } from './dateFormat';

/**
 * Formats a timestamp as dd.MM.yyyy, HH:mm:ss (24 hours), or dd.MM.yyyy with {@code short};
 * a missing value formats the current time.
 */
export function convertTimestamp(ts: number | Date | null | undefined, short = false): string {
  const value = ts ?? Date.now();
  return short ? formatDate(value) : formatDateTime(value, true);
}

// Creating a formatter is expensive; every answer shows two numbers.
const compactNumber = new Intl.NumberFormat('en', { notation: 'compact' });

export function formatNumber(number: number): string {
  return compactNumber.format(number);
}

/**
 * The name to show for whoever wrote or created something. Content of deleted accounts stays without
 * its author; the backend sends "deleted" (forum) or nothing (events, gallery) for them.
 */
export function authorName(name: string | null | undefined): string {
  return name && name !== 'deleted' ? name : 'Gelöschtes Mitglied';
}

export const ROLES = ["Besucher", "Frischling", "Mitglied", "Vorstand", "Admin"] as const;
export type Role = (typeof ROLES)[number];
const roles: readonly string[] = ROLES;

export function hasRequiredRole(userRole: string | null | undefined, requiredRole?: string | null): boolean {
  if (!userRole) return false;
  if (!requiredRole) return true;
  const userIndex = roles.indexOf(userRole);
  const requiredIndex = roles.indexOf(requiredRole);
  if (userIndex === -1 || requiredIndex === -1) return false;
  return userIndex >= requiredIndex;
}

/** Vorstand and Admin may edit and delete content of other users (same rule as the backend). */
export function isModerator(userRole: string | null | undefined): boolean {
  return hasRequiredRole(userRole, "Vorstand");
}

/**
 * Whether the signed-in user may edit or delete an item: its creator (compared by id, so a
 * renamed account keeps its rights) or a moderator. Same rule as the backend.
 */
export function canManage(auth: { userId: number | null; roles: string | null }, creatorId: number | null | undefined): boolean {
  if (auth.userId == null) return false;
  return (creatorId != null && creatorId === auth.userId) || isModerator(auth.roles);
}
