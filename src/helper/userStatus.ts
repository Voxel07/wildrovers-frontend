// The account settings edited by the status dialog of the user management.
import type { User } from '../types';

export interface UserStatus {
  isActive: boolean;
  isBlocked: boolean;
  hasPaidCurrentYear: boolean;
  canCreateCategory: boolean;
}

/** Fields of POST /user; the ones left out keep their value. */
export type UserChanges = Partial<UserStatus> & { role?: string };

export const statusOf = (user: User): UserStatus => ({
  isActive: user.isActive ?? true,
  isBlocked: !!user.isBlocked,
  hasPaidCurrentYear: !!user.hasPaidCurrentYear,
  canCreateCategory: !!user.canCreateCategory,
});

/** Only the settings that differ from the user's current ones. */
export function changedStatus(user: User, values: UserStatus): UserChanges {
  const before = statusOf(user);
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => value !== before[key as keyof UserStatus]),
  ) as UserChanges;
}
