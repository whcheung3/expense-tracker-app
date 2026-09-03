/**
 * The Wallet tab: whose cards are on screen, what order they stack in, and what
 * a reorder actually writes back to the accounts table.
 *
 * One convention drives every assertion here, so it is worth stating plainly:
 * the DB calls sort_order 0 the primary account, while the Apple-Wallet-style
 * stack draws the front-most card LAST. So the screen sorts by sort_order
 * DESCENDING to render, and persisting reverses that back — whichever card ends
 * up at the front of the stack is written as sort_order 0.
 */
import React from 'react';
import {
  act,
  fireEvent,
  renderScreen,
  screen,
  settle,
} from '@harness/test-utils';
import WalletScreen from '@app/(tabs)/wallet';
import { fakeSupabase } from '@harness/fake-supabase';
import {
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_RACHEL_CASH,
  ACCOUNT_RACHEL_CHEQUING,
  ACCOUNT_RACHEL_COSTCO,
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_CASH,
  ACCOUNT_SAM_CHEQUING,
  ACCOUNT_SAM_PASSPORT,
  ACCOUNT_SAM_TANGERINE,
  USER_RACHEL,
} from '@harness/fixtures';
import { appState, seedAppStore } from '@harness/store-utils';

/** Rachel's seeded cards, back of the stack first — sort_order 4, 3, 2, 1, 0. */
const RACHEL_STACK = [
  ACCOUNT_RACHEL_CASH.id,
  ACCOUNT_RACHEL_CHEQUING.id,
  ACCOUNT_RACHEL_COSTCO.id,
  ACCOUNT_RACHEL_ION.id,
  ACCOUNT_RACHEL_AVION.id,
];

/** Sam's seeded cards, in the same back-to-front order. */
const SAM_STACK = [
  ACCOUNT_SAM_CASH.id,
  ACCOUNT_SAM_CHEQUING.id,
  ACCOUNT_SAM_TANGERINE.id,
  ACCOUNT_SAM_PASSPORT.id,
  ACCOUNT_SAM_AVION.id,
];

/** Account ids in DOM order: back of the stack first, front-most card last. */
function stackOrder(): string[] {
  const stack = screen.queryByTestId('wallet-card-stack');
  if (!stack) return [];
  return Array.from(stack.querySelectorAll('[data-testid^="wallet-card-"]')).map((el) =>
    el.getAttribute('data-testid')!.replace('wallet-card-', '')
  );
}

/** What the accounts table currently holds for one account. */
function sortOrderOf(accountId: string): number | undefined {
  return fakeSupabase.rows('accounts').find((row) => row.id === accountId)?.sort_order;
}

function sortOrders(accountIds: string[]): Array<number | undefined> {
  return accountIds.map(sortOrderOf);
}

function cardholderTab(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`${name}'s Wallet`) });
}

/**
 * A tap on the stack is a mousedown/mouseup pair that never travels. The screen
 * drives the stack from raw mouse events on web and only treats a press that
 * moved less than 8px as "bring this card to the front", so firing a click
 * would exercise nothing.
 */
async function tapCard(accountId: string): Promise<void> {
  fireEvent.mouseDown(screen.getByTestId(`wallet-card-${accountId}`), { clientY: 240 });
  // The mouseup handler is registered on window, so the event has to bubble up.
  fireEvent.mouseUp(document.body, { clientY: 240 });
  await settle();
}

describe('WalletScreen', () => {
  describe('cardholder tabs', () => {
    it('offers a wallet tab for each household member', async () => {
      await renderScreen(<WalletScreen />);

      expect(cardholderTab('Rachel')).toBeInTheDocument();
      expect(cardholderTab('Sam')).toBeInTheDocument();
    });

    it('opens on Rachel’s wallet and shows only her cards', async () => {
      await renderScreen(<WalletScreen />);

      expect(stackOrder()).toEqual(RACHEL_STACK);
      // Every card face prints its cardholder, so the wrong wallet is visible.
      expect(screen.getAllByText('RACHEL').length).toBeGreaterThan(0);
      expect(screen.queryAllByText('SAM')).toHaveLength(0);
    });

    it('swaps the whole stack the moment the other cardholder is picked', async () => {
      const { user } = await renderScreen(<WalletScreen />);

      await user.click(cardholderTab('Sam'));

      // No settle(): switching is resolved from data already in the store, so
      // the new stack must be on screen without waiting for a fetch.
      expect(stackOrder()).toEqual(SAM_STACK);
      expect(screen.getByTestId('wallet-primary-card-name')).toHaveTextContent(
        'Avion Visa Infinite'
      );
      expect(screen.queryAllByText('RACHEL')).toHaveLength(0);
    });
  });

  describe('the card stack', () => {
    it('draws the primary account as the front-most card', async () => {
      await renderScreen(<WalletScreen />);

      // sort_order 0 is Rachel's Avion, and the front of the stack renders last.
      expect(stackOrder()[stackOrder().length - 1]).toBe(ACCOUNT_RACHEL_AVION.id);
      expect(screen.getByTestId('wallet-primary-card-name')).toHaveTextContent(
        'Avion Visa Platinum'
      );
    });

    it('breaks a tie on sort_order by card name', async () => {
      // Two cards sharing sort_order 3: without the name tie-break their order
      // would be decided by whichever row the query happened to return first.
      fakeSupabase.rows('accounts').find((row) => row.id === ACCOUNT_RACHEL_COSTCO.id)!
        .sort_order = 3;

      await renderScreen(<WalletScreen />);

      expect(stackOrder()).toEqual([
        ACCOUNT_RACHEL_CASH.id, // 4
        ACCOUNT_RACHEL_COSTCO.id, // 3, "CIBC Costco Mastercard"
        ACCOUNT_RACHEL_CHEQUING.id, // 3, "RBC Royal Bank Debit Card"
        ACCOUNT_RACHEL_ION.id, // 1
        ACCOUNT_RACHEL_AVION.id, // 0
      ]);
    });

    it('keeps a tied pair in place when the accounts come back in a different row order', async () => {
      fakeSupabase.rows('accounts').find((row) => row.id === ACCOUNT_RACHEL_COSTCO.id)!
        .sort_order = 3;
      await renderScreen(<WalletScreen />);
      const before = stackOrder();

      // The tab does a silent refresh every time it is focused, and rows tied on
      // sort_order can arrive either way round; the stack must not shuffle.
      fakeSupabase.replaceRows('accounts', [...fakeSupabase.rows('accounts')].reverse());
      await act(async () => {
        await appState().refreshAccounts();
      });

      expect(stackOrder()).toEqual(before);
    });

    it('shows an empty stack rather than crashing for a cardholder with no cards', async () => {
      fakeSupabase.replaceRows(
        'accounts',
        fakeSupabase.rows('accounts').filter((row) => row.user_id !== USER_RACHEL.id)
      );

      const { user } = await renderScreen(<WalletScreen />);

      expect(screen.getByText('No payment cards found')).toBeInTheDocument();
      expect(screen.queryByTestId('wallet-card-stack')).not.toBeInTheDocument();
      expect(screen.queryByTestId('wallet-primary-card-name')).not.toBeInTheDocument();

      // The other cardholder still works, so the empty state is not a dead end.
      await user.click(cardholderTab('Sam'));
      expect(stackOrder()).toEqual(SAM_STACK);
    });

    it('shows a placeholder while the wallet is still loading', async () => {
      seedAppStore({ isLoading: true });

      await renderScreen(<WalletScreen />);

      expect(screen.getByText('Loading wallet...')).toBeInTheDocument();
      expect(screen.getByText('Loading cards...')).toBeInTheDocument();
      expect(screen.queryByTestId('wallet-card-stack')).not.toBeInTheDocument();
    });
  });

  describe('reordering the stack', () => {
    it('brings a tapped card to the front of the stack', async () => {
      await renderScreen(<WalletScreen />);

      await tapCard(ACCOUNT_RACHEL_ION.id);

      expect(stackOrder()).toEqual([
        ACCOUNT_RACHEL_CASH.id,
        ACCOUNT_RACHEL_CHEQUING.id,
        ACCOUNT_RACHEL_COSTCO.id,
        ACCOUNT_RACHEL_AVION.id,
        ACCOUNT_RACHEL_ION.id,
      ]);
      expect(screen.getByTestId('wallet-primary-card-name')).toHaveTextContent('ION+ Visa');
    });

    it('persists the front-most card as sort_order 0', async () => {
      await renderScreen(<WalletScreen />);

      await tapCard(ACCOUNT_RACHEL_ION.id);

      // Front of the stack -> 0, then back through the stack: 1, 2, 3, 4.
      expect(
        sortOrders([
          ACCOUNT_RACHEL_ION.id,
          ACCOUNT_RACHEL_AVION.id,
          ACCOUNT_RACHEL_COSTCO.id,
          ACCOUNT_RACHEL_CHEQUING.id,
          ACCOUNT_RACHEL_CASH.id,
        ])
      ).toEqual([0, 1, 2, 3, 4]);
    });

    it('leaves the other cardholder’s accounts alone', async () => {
      await renderScreen(<WalletScreen />);

      await tapCard(ACCOUNT_RACHEL_CASH.id);

      expect(sortOrders(SAM_STACK)).toEqual([4, 3, 2, 1, 0]);
    });

    it('promotes a card from the very back of the stack', async () => {
      await renderScreen(<WalletScreen />);

      await tapCard(ACCOUNT_RACHEL_CASH.id);

      expect(stackOrder()).toEqual([
        ACCOUNT_RACHEL_CHEQUING.id,
        ACCOUNT_RACHEL_COSTCO.id,
        ACCOUNT_RACHEL_ION.id,
        ACCOUNT_RACHEL_AVION.id,
        ACCOUNT_RACHEL_CASH.id,
      ]);
      expect(sortOrderOf(ACCOUNT_RACHEL_CASH.id)).toBe(0);
      expect(sortOrderOf(ACCOUNT_RACHEL_AVION.id)).toBe(1);
    });

    it('writes only the accounts whose sort_order actually changed', async () => {
      await renderScreen(<WalletScreen />);
      fakeSupabase.clearQueryLog();

      // Promoting the second card only swaps the front two; the three behind
      // them keep the sort_order they already had and must not be written.
      await tapCard(ACCOUNT_RACHEL_ION.id);

      expect(fakeSupabase.countQueries('accounts', 'update')).toBe(2);
    });

    it('does nothing when the card already at the front is tapped', async () => {
      await renderScreen(<WalletScreen />);
      fakeSupabase.clearQueryLog();

      await tapCard(ACCOUNT_RACHEL_AVION.id);

      expect(stackOrder()).toEqual(RACHEL_STACK);
      expect(fakeSupabase.countQueries('accounts', 'update')).toBe(0);
    });

    it('keeps the reordered stack on screen when the write fails', async () => {
      fakeSupabase.failAlways('accounts', 'update', 'network down');
      await renderScreen(<WalletScreen />);

      await tapCard(ACCOUNT_RACHEL_ION.id);

      // The reorder is optimistic: the user keeps the order they chose even
      // though nothing reached the accounts table.
      expect(stackOrder()[stackOrder().length - 1]).toBe(ACCOUNT_RACHEL_ION.id);
      expect(sortOrders([ACCOUNT_RACHEL_ION.id, ACCOUNT_RACHEL_AVION.id])).toEqual([1, 0]);
    });
  });

  // Not covered on purpose: the "add card" modal and the edit-mode remove
  // button. `showAddModal` and `isEditMode` are never set to true anywhere in
  // wallet.tsx, so neither handler is reachable from the rendered UI — see the
  // report accompanying these tests.
});
