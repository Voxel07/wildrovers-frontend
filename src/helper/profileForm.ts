// Values of the profile's edit form.
import type { User } from '../types';

/** yyyy-MM-dd of the registration (epoch ms), the default "Mitglied seit"; '' when unknown. */
export const registrationDay = (regDate: number | null | undefined) =>
  (regDate ? new Date(regDate).toLocaleDateString('sv-SE') : '');

export function toEditData(profile: Partial<User>) {
  return {
    phrase: profile.phrase || '',
    birthday: profile.birthday || '',
    // Prefilled with the registration date, which is shown while no join date is set.
    joinedOn: profile.joinedOn || registrationDay(profile.regDate),
    ribbon: profile.ribbon || '',
    ribbonColor: profile.ribbonColor || '',
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    email: profile.email || '',
    userName: profile.userName || ''
  };
}
