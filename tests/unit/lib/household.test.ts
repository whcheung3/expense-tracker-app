/**
 * resolveHousehold decides which of the two DB users is "me". There is no auth,
 * so every label, settlement side and wallet tab downstream hangs off this one
 * name anchor and its positional fallback — both are pinned here explicitly.
 */
import { PRIMARY_USER_NAME, resolveHousehold } from '@/lib/household';
import type { User } from '@/lib/types';
import { USER_RACHEL, USER_SAM, USERS } from '@harness/fixtures';

function makeUser(id: string, name: string): User {
  return { id, name, created_at: '2021-08-01T00:00:00.000Z' };
}

describe('resolveHousehold', () => {
  it('picks the user named Sam as me and the remaining user as the partner', () => {
    // USERS is ordered the way api.getUsers() returns it — Rachel first — so a
    // pass here proves the name anchor beats position, not that it agrees with it.
    expect(resolveHousehold(USERS)).toEqual({ me: USER_SAM, partner: USER_RACHEL });
  });

  it('resolves the same pair when the users arrive in the opposite order', () => {
    expect(resolveHousehold([USER_SAM, USER_RACHEL])).toEqual({
      me: USER_SAM,
      partner: USER_RACHEL,
    });
  });

  it('matches the primary user name case-insensitively', () => {
    const shouty = makeUser('user-primary', PRIMARY_USER_NAME.toUpperCase());

    expect(resolveHousehold([USER_RACHEL, shouty])).toEqual({
      me: shouty,
      partner: USER_RACHEL,
    });
  });

  it('returns no household members at all when the user list is empty', () => {
    expect(resolveHousehold([])).toEqual({ me: null, partner: null });
  });

  it('leaves the partner null when the primary user is the only member', () => {
    expect(resolveHousehold([USER_SAM])).toEqual({ me: USER_SAM, partner: null });
  });

  it('leaves the partner null when the only member is not the primary user', () => {
    expect(resolveHousehold([USER_RACHEL])).toEqual({ me: USER_RACHEL, partner: null });
  });

  it('falls back to the first user as me when the primary user has been renamed', () => {
    // Renaming "Sam" in the DB must never blank out the UI: whoever sorts first
    // becomes me, and the other member is still resolved as the partner.
    const alex = makeUser('user-alex', 'Alex');

    expect(resolveHousehold([alex, USER_RACHEL])).toEqual({ me: alex, partner: USER_RACHEL });
  });

  it('keeps the fallback anchored on position, so the same renamed list flips with its order', () => {
    const alex = makeUser('user-alex', 'Alex');

    expect(resolveHousehold([USER_RACHEL, alex])).toEqual({ me: USER_RACHEL, partner: alex });
  });
});
