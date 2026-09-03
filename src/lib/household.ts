import { User } from './types';

/**
 * There is no auth yet, so the app needs one anchor to know which of the two
 * household members is "me" (the person using the app). This is the ONLY place a
 * user name is hardcoded — every label, settlement side and wallet tab is derived
 * from the `users` table via resolveHousehold() below.
 */
export const PRIMARY_USER_NAME = 'Sam';

export interface Household {
  me: User | null;
  partner: User | null;
}

/**
 * Splits the household into "me" and "partner" from the DB user list.
 * Falls back to positional order so a renamed user never blanks out the UI.
 */
export function resolveHousehold(users: User[]): Household {
  if (users.length === 0) return { me: null, partner: null };

  const target = PRIMARY_USER_NAME.toLowerCase();
  const me = users.find(u => u.name.toLowerCase() === target) || users[0];
  const partner = users.find(u => u.id !== me.id) || null;

  return { me, partner };
}
