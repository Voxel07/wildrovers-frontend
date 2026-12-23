// Logic of the booking form of the Teamkasse (TreasuryWidget).

/** Account that can be picked as payer or recipient. */
export interface Member {
  id: number;
  userName: string;
  role: string;
}

/**
 * The member a booking is linked to: the one picked in the name field, as long as the text in the
 * field is still their name. Typing over it makes the text a free name; null then.
 */
export function selectedMember(picked: Member | string | null, text: string): Member | null {
  return typeof picked === 'object' && picked !== null && picked.userName.trim() === text.trim() ? picked : null;
}
