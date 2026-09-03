/**
 * The money logic. `owed_amount` is three-state — null = 50/50, 0 = personal,
 * a number = a custom amount owed to the payer — and a regression in any of the
 * three silently changes who owes whom, so each state is covered on its own as
 * well as through the full August fixture.
 */
import { calculateSettlement } from '@/lib/settlement';
import type { Transaction, User } from '@/lib/types';
import {
  AUG_2026_TRANSACTIONS,
  makeTransaction,
  USER_RACHEL,
  USER_SAM,
  USERS,
} from '@harness/fixtures';

/**
 * Postgres NUMERIC columns arrive over the wire as strings, which the generated
 * Transaction type does not model. Keeping the cast in one place makes the
 * "coerced with Number()" tests read like the payload the app actually receives.
 */
function wireAmount(value: string): number {
  return value as unknown as number;
}

/** Someone outside the household — a legacy row whose payer is no longer a member. */
const USER_GUEST: User = {
  id: 'user-guest',
  name: 'Guest',
  created_at: '2021-08-01T00:00:00.000Z',
};

describe('calculateSettlement', () => {
  describe('the August 2026 household', () => {
    it('settles the seeded month to Sam owes Rachel $40.00', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, USERS);

      expect(result.message).toBe('Sam owes Rachel $40.00');
    });

    it('names Sam the debtor and Rachel the creditor for that month', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, USERS);

      expect(result.debtor).toEqual(USER_SAM);
      expect(result.creditor).toEqual(USER_RACHEL);
      expect(result.me).toEqual(USER_SAM);
      expect(result.partner).toEqual(USER_RACHEL);
    });

    it('reaches that net from 140.00 owed to Rachel against 100.00 owed to Sam', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, USERS);

      // 240 split 50/50 + a 20 custom, with the 80 coat excluded as personal.
      expect(result.owedToPartner).toBe(140);
      // 100 split 50/50 + the 50 condo fee owed in full.
      expect(result.owedToMe).toBe(100);
      expect(result.net).toBe(40);
    });

    it('settles the same month identically when the users arrive in the other order', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, [USER_SAM, USER_RACHEL]);

      expect(result.message).toBe('Sam owes Rachel $40.00');
      expect(result.net).toBe(40);
    });
  });

  describe('the three states of owed_amount', () => {
    it('owes the payer half the total when owed_amount is null', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 99, owed_amount: null }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(49.5);
      expect(result.message).toBe('Sam owes Rachel $49.50');
    });

    it('owes the payer exactly the custom amount rather than half the total', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 300, owed_amount: 25 }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(25);
      expect(result.message).toBe('Sam owes Rachel $25.00');
    });

    it('contributes nothing when owed_amount is 0, however large the total', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 5000, owed_amount: 0 }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(0);
      expect(result.owedToMe).toBe(0);
      expect(result.message).toBe('All settled up');
    });
  });

  describe('direction and balance', () => {
    it('reverses the message when the partner owes me instead', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_SAM.id, total_amount: 200, owed_amount: null }),
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 60, owed_amount: null }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.net).toBe(-70);
      expect(result.message).toBe('Rachel owes Sam $70.00');
      expect(result.debtor).toEqual(USER_RACHEL);
      expect(result.creditor).toEqual(USER_SAM);
    });

    it('reports all settled up with no debtor when both sides are owed the same', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 100, owed_amount: null }),
        makeTransaction({ paid_by: USER_SAM.id, total_amount: 50, owed_amount: 50 }),
      ];

      const result = calculateSettlement(transactions, USERS);

      // Both sides carry a real balance — it is the net, not the absence of
      // spending, that settles the month.
      expect(result.owedToPartner).toBe(50);
      expect(result.owedToMe).toBe(50);
      expect(result.net).toBe(0);
      expect(result.message).toBe('All settled up');
      expect(result.debtor).toBeNull();
      expect(result.creditor).toBeNull();
    });

    it('reports all settled up for a month with no transactions at all', () => {
      const result = calculateSettlement([], USERS);

      expect(result.owedToMe).toBe(0);
      expect(result.owedToPartner).toBe(0);
      expect(result.net).toBe(0);
      expect(result.message).toBe('All settled up');
      expect(result.debtor).toBeNull();
      expect(result.creditor).toBeNull();
      expect(result.me).toEqual(USER_SAM);
      expect(result.partner).toEqual(USER_RACHEL);
    });
  });

  describe('when the household is not resolvable', () => {
    it('says users are not loaded when the user list is empty', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, []);

      expect(result.message).toBe('Users not loaded');
      expect(result.me).toBeNull();
      expect(result.partner).toBeNull();
      expect(result.debtor).toBeNull();
      expect(result.creditor).toBeNull();
    });

    it('skips the whole calculation when there is no partner to settle with', () => {
      const result = calculateSettlement(AUG_2026_TRANSACTIONS, [USER_SAM]);

      expect(result.message).toBe('Users not loaded');
      expect(result.me).toEqual(USER_SAM);
      expect(result.partner).toBeNull();
      expect(result.owedToMe).toBe(0);
      expect(result.owedToPartner).toBe(0);
      expect(result.net).toBe(0);
    });
  });

  describe('rows that are not the household', () => {
    it('ignores a transaction paid by someone who is not a household member', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 100, owed_amount: null }),
        makeTransaction({ paid_by: USER_GUEST.id, total_amount: 900, owed_amount: null }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(50);
      expect(result.owedToMe).toBe(0);
      expect(result.message).toBe('Sam owes Rachel $50.00');
    });
  });

  describe('amounts that arrive as strings', () => {
    it('adds up NUMERIC columns delivered as strings instead of concatenating them', () => {
      const transactions: Transaction[] = [
        makeTransaction({
          paid_by: USER_RACHEL.id,
          total_amount: wireAmount('240'),
          owed_amount: null,
        }),
        makeTransaction({
          paid_by: USER_SAM.id,
          total_amount: wireAmount('100.00'),
          owed_amount: wireAmount('20.00'),
        }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(120);
      expect(result.owedToMe).toBe(20);
      expect(result.net).toBe(100);
      expect(result.message).toBe('Sam owes Rachel $100.00');
    });

    it('still treats a personal split as personal when the 0 arrives as a string', () => {
      // The `=== 0` guard misses '0', so this leans on Number('0') instead —
      // worth pinning, because the two paths must agree.
      const transactions = [
        makeTransaction({
          paid_by: USER_RACHEL.id,
          total_amount: wireAmount('80'),
          owed_amount: wireAmount('0'),
        }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.owedToPartner).toBe(0);
      expect(result.message).toBe('All settled up');
    });
  });

  describe('floating point money', () => {
    it('rounds a 0.1 + 0.2 balance to $0.30 in the message', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 0.2, owed_amount: null }),
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 0.4, owed_amount: null }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.net).toBeCloseTo(0.3, 10);
      expect(result.message).toBe('Sam owes Rachel $0.30');
    });

    it('shows a sub-cent binary residue as $0.00 while still naming a debtor', () => {
      // 0.1 + 0.2 is not exactly 0.3 in IEEE-754, so a month that balances on
      // paper leaves a ~5.5e-17 net. Nothing rounds it away today: the message
      // reads $0.00 but the debtor is still set. Pinned so a future epsilon
      // tolerance is a deliberate change rather than an accident.
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 0.2, owed_amount: null }),
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 0.4, owed_amount: null }),
        makeTransaction({ paid_by: USER_SAM.id, total_amount: 0.3, owed_amount: 0.3 }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.net).not.toBe(0);
      expect(result.net).toBeCloseTo(0, 10);
      expect(result.message).toBe('Sam owes Rachel $0.00');
      expect(result.debtor).toEqual(USER_SAM);
    });
  });

  describe('large balances', () => {
    it('groups thousands in the message', () => {
      const transactions = [
        makeTransaction({ paid_by: USER_RACHEL.id, total_amount: 24691.2, owed_amount: null }),
      ];

      const result = calculateSettlement(transactions, USERS);

      expect(result.net).toBe(12345.6);
      expect(result.message).toBe('Sam owes Rachel $12,345.60');
    });
  });
});
