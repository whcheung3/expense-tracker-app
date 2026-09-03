/**
 * The Tabular tab — an Excel-style grid over one month of transactions, with
 * per-column filters, a three-state sort, and every cell editable in place.
 *
 * Three things shape almost every test here:
 *
 *   1. The screen re-reads the month from Supabase on mount and on focus, so a
 *      test has to seed the fake database as well as the store — otherwise the
 *      background sync overwrites whatever was seeded and the assertions race
 *      it. `seedTabular` does both.
 *   2. Several interactions run on a timer (the item input defers its blur by
 *      180ms, picking "Custom" focuses the owed cell 50ms later, toasts expire
 *      after 3.5s) and Insert Row reads the wall clock, so the whole file runs
 *      on a frozen one.
 *   3. Anything that writes kicks off a save-refetch-toast chain, so those
 *      interactions go through `fireAndSettle` — see the note on it.
 */
import React from 'react';
import { act, fireEvent, freezeTime, renderScreen, screen, within } from '@harness/test-utils';

jest.setTimeout(45000);

import { fakeSupabase } from '@harness/fake-supabase';
import { seedAppStore, toastState } from '@harness/store-utils';
import {
  ACCOUNTS,
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_CHEQUING,
  AUG_2026_TRANSACTIONS,
  CATEGORIES,
  JUL_2026_TRANSACTIONS,
  USERS,
  USER_RACHEL,
  USER_SAM,
  categoryId,
  makeTransaction,
} from '@harness/fixtures';
import type { Transaction } from '@/lib/types';
import TabularScreen, {
  deriveSplitType,
  processTransactions,
  type ProcessTransactionsInput,
} from '@app/(tabs)/tabular';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Puts one month's rows in both places the screen reads from: the fake database
 * (the mount and focus fetches re-read it) and the store (so the first paint
 * already has them). Seeding only the store would let the background sync wipe
 * the fixture out from under the test.
 */
function seedTabular(
  transactions: Transaction[],
  everyMonthInDb: Transaction[] = transactions
): void {
  fakeSupabase.replaceRows('transactions', JSON.parse(JSON.stringify(everyMonthInDb)));
  seedAppStore({ transactions });
}

/** Lets an already-running promise chain unwind inside whatever act() we are in. */
async function drain(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

/**
 * Fires an event and unwinds everything it started without ever leaving act().
 *
 * The write handlers chain several awaits — update, refetch the month, toast —
 * and Insert Row fires a follow-up fetch it never awaits at all. `fireEvent` is
 * synchronous, so act() is entered before any of that chain gets to run;
 * user-event cannot offer the same guarantee, because it yields to the
 * microtask queue before handing control back and the tail of the chain then
 * resolves between two act() calls, which is exactly what React warns about.
 */
async function fireAndSettle(fire: () => void): Promise<void> {
  await act(async () => {
    fire();
    await drain();
  });
}

/** renderScreen plus one more drain, since mounting also fetches the month. */
async function mountTabular(): Promise<Awaited<ReturnType<typeof renderScreen>>> {
  const result = await renderScreen(<TabularScreen />);
  await act(() => drain());
  return result;
}

/** The ids of the rows currently rendered, in the order they appear. */
function rowIds(): string[] {
  return screen.queryAllByTestId('tabular-row').map((row) => row.getAttribute('data-row-id') ?? '');
}

function dbRow(id: string): Record<string, any> | undefined {
  return fakeSupabase.snapshot('transactions').find((row) => row.id === id);
}

/** The item cell owns the testid because SmartItemInput hardcodes its own. */
function itemInput(txnId: string): HTMLInputElement {
  return within(screen.getByTestId(`item-cell-${txnId}`)).getByTestId(
    'smart-item-input'
  ) as HTMLInputElement;
}

async function openFilterMenu(
  user: Awaited<ReturnType<typeof renderScreen>>['user'],
  which: 'category' | 'paidBy' | 'split'
): Promise<HTMLElement> {
  await user.click(screen.getByTestId(`filter-trigger-${which}`));
  return screen.getByTestId(`filter-popover-${which}`);
}

/** Types into the global search box. It is a controlled RN TextInput on web. */
function search(value: string): void {
  fireEvent.change(screen.getByTestId('global-search'), { target: { value } });
}

// The five August rows, in the order the month query returns them
// (date descending, then created_at descending).
const AUG_ORDER = [
  'txn-aug-condo-sam',
  'txn-aug-lunch-sam',
  'txn-aug-clothes-rachel',
  'txn-aug-dinner-rachel',
  'txn-aug-grocery-rachel',
];

/**
 * A month built purely to exercise the split-type derivation: one row sitting
 * at exactly half its total, one deliberately off it, and one owing nothing.
 * The stock August fixture has no exactly-half row, so 'even' is unreachable
 * with it.
 */
const SPLIT_ROWS: Transaction[] = [
  makeTransaction({
    id: 'txn-split-even',
    date: '2026-08-20',
    created_at: '2026-08-20T12:00:00.000Z',
    item: 'Shared Groceries',
    category: 'Grocery',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_AVION.id,
    total_amount: 100,
    owed_amount: 50, // exactly half -> 'even'
  }),
  makeTransaction({
    id: 'txn-split-custom',
    date: '2026-08-19',
    created_at: '2026-08-19T12:00:00.000Z',
    item: 'Concert Tickets',
    category: 'Entertainment',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_ION.id,
    total_amount: 60,
    owed_amount: 20, // nowhere near half -> 'custom'
  }),
  makeTransaction({
    id: 'txn-split-none',
    date: '2026-08-18',
    created_at: '2026-08-18T12:00:00.000Z',
    item: 'Solo Haircut',
    category: 'Other',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_CHEQUING.id,
    total_amount: 80,
    owed_amount: 0, // -> 'none'
  }),
];

beforeEach(() => {
  freezeTime();
});

// ---------------------------------------------------------------------------

describe('TabularScreen', () => {
  describe('the grid itself', () => {
    it('renders one row per transaction in the selected month', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      expect(rowIds()).toEqual(AUG_ORDER);
      expect(screen.getByTestId('visible-row-count')).toHaveTextContent('5');
    });

    it('tells the user nothing matched when every row is filtered out', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      search('nothing-matches-this');

      expect(rowIds()).toEqual([]);
      expect(screen.getByText('No transactions match the criteria.')).toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Column filters
  // -------------------------------------------------------------------------

  describe('the column filters', () => {
    it('keeps only the rows in the ticked category', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'category');
      await user.click(within(menu).getByRole('checkbox', { name: 'Dinner' }));

      expect(rowIds()).toEqual(['txn-aug-dinner-rachel']);
    });

    it('widens the category filter to the union of every ticked category', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'category');
      await user.click(within(menu).getByRole('checkbox', { name: 'Dinner' }));
      await user.click(within(menu).getByRole('checkbox', { name: 'Condo' }));

      expect(rowIds()).toEqual(['txn-aug-condo-sam', 'txn-aug-dinner-rachel']);
    });

    it('drops a category from the filter when its box is unticked again', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'category');
      const dinner = within(menu).getByRole('checkbox', { name: 'Dinner' });
      await user.click(dinner);
      await user.click(dinner);

      expect(rowIds()).toEqual(AUG_ORDER);
    });

    it('keeps only the rows paid by the ticked member', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'paidBy');
      await user.click(within(menu).getByRole('checkbox', { name: 'Sam' }));

      expect(rowIds()).toEqual(['txn-aug-condo-sam', 'txn-aug-lunch-sam']);
    });

    it('shows every row again when the paid-by popover Clear link is used', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'paidBy');
      await user.click(within(menu).getByRole('checkbox', { name: 'Sam' }));
      await user.click(within(menu).getByRole('button', { name: 'Clear' }));

      expect(rowIds()).toEqual(AUG_ORDER);
    });

    it('keeps only the row owing exactly half its total under the 50/50 filter', async () => {
      seedTabular(SPLIT_ROWS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'split');
      await user.click(within(menu).getByRole('checkbox', { name: '50/50 Even' }));

      expect(rowIds()).toEqual(['txn-split-even']);
    });

    it('keeps only the row owing nothing under the Mine Only filter', async () => {
      seedTabular(SPLIT_ROWS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'split');
      await user.click(within(menu).getByRole('checkbox', { name: 'Mine Only' }));

      expect(rowIds()).toEqual(['txn-split-none']);
    });

    it('keeps the row whose owed amount is nowhere near half under the Custom filter', async () => {
      seedTabular(SPLIT_ROWS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'split');
      await user.click(within(menu).getByRole('checkbox', { name: 'Custom' }));

      expect(rowIds()).toEqual(['txn-split-custom']);
    });

    it('also keeps an exactly-half row under Custom once its dropdown was set to Custom', async () => {
      seedTabular(SPLIT_ROWS);
      const { user } = await mountTabular();

      // Choosing "Custom" changes no amount, so only the explicit override
      // stops this row reading back as 50/50 on the very next render. The
      // dropdown also focuses the owed cell on a 50ms timer.
      await fireAndSettle(() => {
        fireEvent.change(screen.getByTestId('split-cell-txn-split-even'), {
          target: { value: 'custom' },
        });
        jest.advanceTimersByTime(60);
      });

      expect(screen.getByTestId('split-cell-txn-split-even')).toHaveValue('custom');

      const menu = await openFilterMenu(user, 'split');
      await user.click(within(menu).getByRole('checkbox', { name: 'Custom' }));

      expect(rowIds()).toEqual(['txn-split-even', 'txn-split-custom']);
    });
  });

  // -------------------------------------------------------------------------
  // Global search
  // -------------------------------------------------------------------------

  describe('the global search', () => {
    it('keeps the transaction whose item name contains the query', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      search('sushi');

      expect(rowIds()).toEqual(['txn-aug-dinner-rachel']);
    });

    it('keeps the transaction when the search matches its category name only', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      // "Costco Run" contains no "grocery" — the match has to come from the
      // joined category name.
      search('grocery');

      expect(rowIds()).toEqual(['txn-aug-grocery-rachel']);
    });

    it('ignores case when matching the search query', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      search('RAMEN');

      expect(rowIds()).toEqual(['txn-aug-lunch-sam']);
    });

    it('narrows the column filter further rather than replacing it', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'category');
      await user.click(within(menu).getByRole('checkbox', { name: 'Grocery' }));
      await user.click(within(menu).getByRole('checkbox', { name: 'Condo' }));
      expect(rowIds()).toEqual(['txn-aug-condo-sam', 'txn-aug-grocery-rachel']);

      search('costco');

      expect(rowIds()).toEqual(['txn-aug-grocery-rachel']);
    });

    it('restores every row when the search box is cleared by its own button', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      search('sushi');
      expect(rowIds()).toEqual(['txn-aug-dinner-rachel']);

      await user.click(screen.getByTestId('clear-global-search'));

      expect(rowIds()).toEqual(AUG_ORDER);
    });
  });

  // -------------------------------------------------------------------------
  // Sorting
  // -------------------------------------------------------------------------

  describe('column sorting', () => {
    it('cycles a column through ascending, descending and back to unsorted', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const header = screen.getByTestId('sort-total_amount');
      expect(within(header).getByTestId('icon-swap-vertical-outline')).toBeInTheDocument();

      await user.click(header);
      expect(rowIds()).toEqual([
        'txn-aug-condo-sam', // 50
        'txn-aug-dinner-rachel', // 60
        'txn-aug-clothes-rachel', // 80
        'txn-aug-lunch-sam', // 100
        'txn-aug-grocery-rachel', // 240
      ]);
      expect(within(header).getByTestId('icon-arrow-up')).toBeInTheDocument();

      await user.click(header);
      expect(rowIds()).toEqual([
        'txn-aug-grocery-rachel',
        'txn-aug-lunch-sam',
        'txn-aug-clothes-rachel',
        'txn-aug-dinner-rachel',
        'txn-aug-condo-sam',
      ]);
      expect(within(header).getByTestId('icon-arrow-down')).toBeInTheDocument();

      await user.click(header);
      expect(rowIds()).toEqual(AUG_ORDER);
      expect(within(header).getByTestId('icon-swap-vertical-outline')).toBeInTheDocument();
    });

    it('sorts by date, oldest first', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-date'));

      expect(rowIds()).toEqual([
        'txn-aug-grocery-rachel', // 2026-08-02
        'txn-aug-dinner-rachel', // 2026-08-09
        'txn-aug-lunch-sam', // 2026-08-14
        'txn-aug-clothes-rachel', // 2026-08-14
        'txn-aug-condo-sam', // 2026-08-25
      ]);
    });

    it('sorts by item name alphabetically', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-item'));

      expect(rowIds()).toEqual([
        'txn-aug-condo-sam', // Condo Fee
        'txn-aug-grocery-rachel', // Costco Run
        'txn-aug-lunch-sam', // Ramen Lunch
        'txn-aug-dinner-rachel', // Sushi Dinner
        'txn-aug-clothes-rachel', // Winter Coat
      ]);
    });

    it('sorts by category name, not by category id', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-category'));

      expect(rowIds()).toEqual([
        'txn-aug-clothes-rachel', // Clothes
        'txn-aug-condo-sam', // Condo
        'txn-aug-dinner-rachel', // Dinner
        'txn-aug-grocery-rachel', // Grocery
        'txn-aug-lunch-sam', // Lunch
      ]);
    });

    it('sorts by the payer name', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-paid_by'));

      expect(rowIds()).toEqual([
        'txn-aug-clothes-rachel',
        'txn-aug-dinner-rachel',
        'txn-aug-grocery-rachel',
        'txn-aug-condo-sam',
        'txn-aug-lunch-sam',
      ]);
    });

    it('sorts by the account name', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-account'));

      expect(rowIds()).toEqual([
        'txn-aug-lunch-sam', // Avion Visa Infinite
        'txn-aug-grocery-rachel', // Avion Visa Platinum
        'txn-aug-clothes-rachel', // CIBC Costco Mastercard
        'txn-aug-dinner-rachel', // ION+ Visa
        'txn-aug-condo-sam', // ScotiaCard Debit
      ]);
    });

    it('sorts the owed column numerically, counting a null as nothing owed', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('sort-owed_amount'));

      expect(rowIds()).toEqual([
        'txn-aug-lunch-sam', // null -> 0
        'txn-aug-clothes-rachel', // 0
        'txn-aug-grocery-rachel', // null -> 0
        'txn-aug-dinner-rachel', // 20
        'txn-aug-condo-sam', // 50
      ]);
    });

    it('sorts by the amount typed into a cell rather than the one still on the server', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      // 240 is the largest total in the month; 5 makes it the smallest, but
      // only if the sort reads the uncommitted local edit.
      fireEvent.change(screen.getByTestId('total-cell-txn-aug-grocery-rachel'), {
        target: { value: '5' },
      });

      await user.click(screen.getByTestId('sort-total_amount'));

      expect(rowIds()).toEqual([
        'txn-aug-grocery-rachel', // 5, locally
        'txn-aug-condo-sam', // 50
        'txn-aug-dinner-rachel', // 60
        'txn-aug-clothes-rachel', // 80
        'txn-aug-lunch-sam', // 100
      ]);
      expect(dbRow('txn-aug-grocery-rachel')?.total_amount).toBe(240);
    });
  });

  // -------------------------------------------------------------------------
  // Pinning
  // -------------------------------------------------------------------------

  describe('pinning a newly inserted row', () => {
    it('keeps the new row at the very top even under a sort that would bury it', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));
      const newId = rowIds()[0];

      // Descending by total would put a brand-new $0 row dead last.
      await user.click(screen.getByTestId('sort-total_amount'));
      await user.click(screen.getByTestId('sort-total_amount'));

      expect(rowIds()[0]).toBe(newId);
      expect(rowIds()[1]).toBe('txn-aug-grocery-rachel');
    });

    it('keeps the new row at the top of a filtered view it still belongs to', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));
      const newId = rowIds()[0];

      // A new row defaults to Grocery, so it survives this filter.
      const menu = await openFilterMenu(user, 'category');
      await user.click(within(menu).getByRole('checkbox', { name: 'Grocery' }));

      expect(rowIds()).toEqual([newId, 'txn-aug-grocery-rachel']);
    });

    it('stops treating the row as new once the month has been switched away and back', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));
      const newId = rowIds()[0];
      expect(screen.getByText('NEW')).toBeInTheDocument();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('month-pill-Jul')));
      await fireAndSettle(() => fireEvent.click(screen.getByTestId('month-pill-Aug')));

      expect(rowIds()).toContain(newId);
      expect(screen.queryByText('NEW')).not.toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Toolbar counters and clearing
  // -------------------------------------------------------------------------

  describe('the toolbar summary', () => {
    it('totals every row in the month before any filtering', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      expect(screen.getByTestId('visible-total').textContent).toBe('$530.00');
    });

    it('totals only the rows the filters left visible', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'paidBy');
      await user.click(within(menu).getByRole('checkbox', { name: 'Sam' }));

      expect(screen.getByTestId('visible-row-count')).toHaveTextContent('2');
      expect(screen.getByTestId('visible-total').textContent).toBe('$150.00');
    });

    it('drops the total to zero when nothing matches', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      search('nothing-matches-this');

      expect(screen.getByTestId('visible-total').textContent).toBe('$0.00');
    });

    it('offers no Clear control until something is actually filtered or sorted', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      expect(screen.queryByTestId('clear-all-filters')).not.toBeInTheDocument();

      search('sushi');

      expect(screen.getByTestId('clear-all-filters')).toBeInTheDocument();
    });

    it('restores the full unsorted month when Clear is pressed', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      const menu = await openFilterMenu(user, 'category');
      await user.click(within(menu).getByRole('checkbox', { name: 'Dinner' }));
      await user.click(screen.getByTestId('sort-item'));
      search('sushi');
      expect(rowIds()).toEqual(['txn-aug-dinner-rachel']);

      await user.click(screen.getByTestId('clear-all-filters'));

      expect(rowIds()).toEqual(AUG_ORDER);
      expect(screen.getByTestId('visible-total').textContent).toBe('$530.00');
      expect(screen.getByTestId('global-search')).toHaveValue('');
      expect(screen.queryByTestId('clear-all-filters')).not.toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Inline editing
  // -------------------------------------------------------------------------

  describe('editing a cell in place', () => {
    it('holds a typed amount locally without writing anything to the database', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();
      fakeSupabase.clearQueryLog();

      const cell = screen.getByTestId('total-cell-txn-aug-dinner-rachel');
      fireEvent.change(cell, { target: { value: '99.5' } });

      expect(cell).toHaveValue(99.5);
      expect(fakeSupabase.countQueries('transactions', 'update')).toBe(0);
      expect(dbRow('txn-aug-dinner-rachel')?.total_amount).toBe(60);
    });

    it('holds a typed item name locally without writing anything to the database', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();
      fakeSupabase.clearQueryLog();

      fireEvent.change(itemInput('txn-aug-dinner-rachel'), { target: { value: 'Omakase' } });

      expect(itemInput('txn-aug-dinner-rachel')).toHaveValue('Omakase');
      expect(fakeSupabase.countQueries('transactions', 'update')).toBe(0);
      expect(dbRow('txn-aug-dinner-rachel')?.item).toBe('Sushi Dinner');
    });

    it('writes the edited amount to the database when Enter commits the cell', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      const cell = screen.getByTestId('total-cell-txn-aug-dinner-rachel');
      fireEvent.change(cell, { target: { value: '75' } });
      await fireAndSettle(() => fireEvent.keyDown(cell, { key: 'Enter' }));

      expect(dbRow('txn-aug-dinner-rachel')?.total_amount).toBe(75);
      expect(toastState()).toMatchObject({ message: 'Saved!', type: 'success' });
    });

    it('writes the edited item name to the database when the cell loses focus', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      const cell = itemInput('txn-aug-dinner-rachel');
      fireEvent.change(cell, { target: { value: 'Omakase' } });
      // The item input defers its blur by 180ms so a click on a suggestion can
      // still land first.
      await fireAndSettle(() => {
        fireEvent.blur(cell);
        jest.advanceTimersByTime(200);
      });

      expect(dbRow('txn-aug-dinner-rachel')?.item).toBe('Omakase');
      expect(toastState()).toMatchObject({ message: 'Saved!', type: 'success' });
    });

    it('writes nothing when a cell is committed without having been changed', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();
      fakeSupabase.clearQueryLog();

      const cell = screen.getByTestId('total-cell-txn-aug-dinner-rachel');
      await fireAndSettle(() => fireEvent.keyDown(cell, { key: 'Enter' }));

      expect(fakeSupabase.countQueries('transactions', 'update')).toBe(0);
      expect(toastState().message).toBeNull();
    });

    it('shows an error toast and leaves the row alone when the commit fails', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      fakeSupabase.failNext('transactions', 'update', 'connection reset');

      const cell = screen.getByTestId('total-cell-txn-aug-dinner-rachel');
      fireEvent.change(cell, { target: { value: '75' } });
      await fireAndSettle(() => fireEvent.keyDown(cell, { key: 'Enter' }));

      expect(dbRow('txn-aug-dinner-rachel')?.total_amount).toBe(60);
      expect(toastState()).toMatchObject({ message: 'Failed to save changes', type: 'error' });
    });
  });

  describe('the instant-save dropdowns', () => {
    it('writes the category the moment it is picked', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('category-cell-txn-aug-dinner-rachel'), {
          target: { value: categoryId('Travel') },
        })
      );

      expect(dbRow('txn-aug-dinner-rachel')?.category_id).toBe(categoryId('Travel'));
      expect(toastState()).toMatchObject({ message: 'Updated', type: 'success' });
    });

    it('moves the row onto the new payer default account when the payer changes', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('paidby-cell-txn-aug-dinner-rachel'), {
          target: { value: USER_SAM.id },
        })
      );

      expect(dbRow('txn-aug-dinner-rachel')).toMatchObject({
        paid_by: USER_SAM.id,
        account_id: ACCOUNT_SAM_AVION.id,
      });
      expect(toastState()).toMatchObject({ message: 'Updated', type: 'success' });
    });

    it('writes the payment account the moment it is picked', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('account-cell-txn-aug-grocery-rachel'), {
          target: { value: ACCOUNT_RACHEL_ION.id },
        })
      );

      expect(dbRow('txn-aug-grocery-rachel')?.account_id).toBe(ACCOUNT_RACHEL_ION.id);
    });

    it('halves the total onto the owed column when the split becomes 50/50', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('split-cell-txn-aug-grocery-rachel'), {
          target: { value: 'even' },
        })
      );

      expect(dbRow('txn-aug-grocery-rachel')?.owed_amount).toBe(120);
      expect(toastState()).toMatchObject({ message: 'Updated', type: 'success' });
    });

    it('zeroes the owed column when the split becomes Mine Only', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('split-cell-txn-aug-dinner-rachel'), {
          target: { value: 'none' },
        })
      );

      expect(dbRow('txn-aug-dinner-rachel')?.owed_amount).toBe(0);
    });

    it('writes the date picked out of the row calendar', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('date-cell-txn-aug-grocery-rachel'));
      await fireAndSettle(() => fireEvent.click(screen.getByTestId('calendar-day-2026-08-21')));

      expect(dbRow('txn-aug-grocery-rachel')?.date).toBe('2026-08-21');
      expect(toastState()).toMatchObject({ message: 'Updated', type: 'success' });
    });

    it('shows an error toast and keeps the stored value when an instant save fails', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      fakeSupabase.failNext('transactions', 'update', 'connection reset');

      await fireAndSettle(() =>
        fireEvent.change(screen.getByTestId('category-cell-txn-aug-dinner-rachel'), {
          target: { value: categoryId('Travel') },
        })
      );

      expect(dbRow('txn-aug-dinner-rachel')?.category_id).toBe(categoryId('Dinner'));
      expect(toastState()).toMatchObject({ message: 'Failed to update', type: 'error' });
    });
  });

  // -------------------------------------------------------------------------
  // Adding a row
  // -------------------------------------------------------------------------

  describe('inserting a row', () => {
    it('stores a blank row and pins it above everything already in the month', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      expect(rowIds()).toHaveLength(6);
      const newId = rowIds()[0];
      expect(AUG_ORDER).not.toContain(newId);
      expect(dbRow(newId)).toMatchObject({
        item: '',
        total_amount: 0,
        owed_amount: 0,
        category_id: categoryId('Grocery'),
        paid_by: USER_RACHEL.id,
      });
      expect(screen.getByText('NEW')).toBeInTheDocument();
      expect(toastState()).toMatchObject({
        message: 'New row inserted at top!',
        type: 'success',
      });
    });

    it('drops the caret straight into the new row description cell', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      expect(document.activeElement).toBe(itemInput(rowIds()[0]));
    });

    it('dates the new row today while the current month is on screen', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      expect(dbRow(rowIds()[0])?.date).toBe('2026-08-15');
    });

    it('borrows the newest existing date when a past month is on screen', async () => {
      seedTabular(AUG_2026_TRANSACTIONS, [...AUG_2026_TRANSACTIONS, ...JUL_2026_TRANSACTIONS]);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('month-pill-Jul')));
      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      // July's newest row is the 18th; today (15 Aug) belongs to another month.
      expect(dbRow(rowIds()[0])?.date).toBe('2026-07-18');
    });

    it('falls back to the first of the month when that month has no rows to borrow from', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('month-pill-May')));
      expect(rowIds()).toEqual([]);

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      expect(dbRow(rowIds()[0])?.date).toBe('2026-05-01');
    });

    it('shows an error toast and adds no row when the insert fails', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      await mountTabular();

      fakeSupabase.failNext('transactions', 'insert', 'permission denied');

      await fireAndSettle(() => fireEvent.click(screen.getByTestId('insert-row')));

      expect(rowIds()).toEqual(AUG_ORDER);
      expect(fakeSupabase.rows('transactions')).toHaveLength(AUG_2026_TRANSACTIONS.length);
      expect(toastState()).toMatchObject({ message: 'Failed to create row', type: 'error' });
    });
  });

  // -------------------------------------------------------------------------
  // Deleting a row
  // -------------------------------------------------------------------------

  describe('deleting a row', () => {
    it('names the row in the confirmation dialog before anything is removed', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('delete-row-txn-aug-dinner-rachel'));

      expect(screen.getByText('Delete Expense?')).toBeInTheDocument();
      expect(screen.getByText('Sushi Dinner')).toBeInTheDocument();
      expect(rowIds()).toEqual(AUG_ORDER);
    });

    it('removes the row from the grid and the database once delete is confirmed', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('delete-row-txn-aug-dinner-rachel'));
      await fireAndSettle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete' })));

      expect(rowIds()).not.toContain('txn-aug-dinner-rachel');
      expect(dbRow('txn-aug-dinner-rachel')).toBeUndefined();
      expect(toastState()).toMatchObject({ message: 'Row deleted', type: 'info' });
    });

    it('keeps the row when the dialog is cancelled', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      await user.click(screen.getByTestId('delete-row-txn-aug-dinner-rachel'));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByText('Delete Expense?')).not.toBeInTheDocument();
      expect(rowIds()).toEqual(AUG_ORDER);
      expect(dbRow('txn-aug-dinner-rachel')).toBeDefined();
    });

    it('shows an error toast and keeps the row when the delete fails', async () => {
      seedTabular(AUG_2026_TRANSACTIONS);
      const { user } = await mountTabular();

      fakeSupabase.failNext('transactions', 'delete', 'permission denied');

      await user.click(screen.getByTestId('delete-row-txn-aug-dinner-rachel'));
      await fireAndSettle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete' })));

      expect(rowIds()).toEqual(AUG_ORDER);
      expect(dbRow('txn-aug-dinner-rachel')).toBeDefined();
      expect(toastState()).toMatchObject({ message: 'Failed to delete row', type: 'error' });
    });
  });
});

// ---------------------------------------------------------------------------
// The pipeline on its own
// ---------------------------------------------------------------------------

/**
 * `filters.item` and `filters.accounts` are honoured by the pipeline, but the
 * Item and Account headers currently ship a sort control and no filter button,
 * so there is no way to reach either one through the grid. They are covered
 * here against the exported helper the screen itself runs on.
 */
describe('processTransactions', () => {
  function input(overrides: Partial<ProcessTransactionsInput> = {}): ProcessTransactionsInput {
    return {
      transactions: AUG_2026_TRANSACTIONS,
      localRows: {},
      categories: CATEGORIES,
      users: USERS,
      accounts: ACCOUNTS,
      globalSearch: '',
      filters: { item: '', categories: [], paidBy: [], accounts: [], splitTypes: [] },
      sortCol: null,
      sortDir: null,
      pinnedNewRowIds: [],
      customSplitRowIds: [],
      ...overrides,
    };
  }

  const ids = (rows: Transaction[]) => rows.map((row) => row.id);

  it('keeps only the rows whose item contains the item filter text', () => {
    const result = processTransactions(input({ filters: { ...input().filters, item: 'coat' } }));

    expect(ids(result)).toEqual(['txn-aug-clothes-rachel']);
  });

  it('ignores case when matching the item filter', () => {
    const result = processTransactions(input({ filters: { ...input().filters, item: 'COSTCO' } }));

    expect(ids(result)).toEqual(['txn-aug-grocery-rachel']);
  });

  it('matches the item filter against a locally edited name, not the stored one', () => {
    const result = processTransactions(
      input({
        filters: { ...input().filters, item: 'omakase' },
        localRows: { 'txn-aug-dinner-rachel': { item: 'Omakase Tasting' } },
      })
    );

    expect(ids(result)).toEqual(['txn-aug-dinner-rachel']);
  });

  it('keeps every row when the item filter is empty', () => {
    expect(processTransactions(input())).toHaveLength(5);
  });

  it('keeps only the rows charged to the accounts in the account filter', () => {
    const result = processTransactions(
      input({
        filters: { ...input().filters, accounts: [ACCOUNT_SAM_CHEQUING.id, ACCOUNT_RACHEL_ION.id] },
      })
    );

    expect(ids(result)).toEqual(['txn-aug-dinner-rachel', 'txn-aug-condo-sam']);
  });

  it('intersects the account filter with the paid-by filter rather than unioning them', () => {
    const result = processTransactions(
      input({
        filters: {
          ...input().filters,
          accounts: [ACCOUNT_SAM_CHEQUING.id, ACCOUNT_RACHEL_ION.id],
          paidBy: [USER_SAM.id],
        },
      })
    );

    expect(ids(result)).toEqual(['txn-aug-condo-sam']);
  });

  it('returns nothing when the account filter names an account nobody used', () => {
    const result = processTransactions(
      input({ filters: { ...input().filters, accounts: ['account-does-not-exist'] } })
    );

    expect(result).toEqual([]);
  });
});

describe('deriveSplitType', () => {
  it('calls a row that owes exactly half its total an even split', () => {
    expect(deriveSplitType({ total_amount: 100, owed_amount: 50 }, false)).toBe('even');
  });

  it('still calls a row even when it is under a cent away from half', () => {
    expect(deriveSplitType({ total_amount: 100, owed_amount: 50.009 }, false)).toBe('even');
  });

  it('calls a row custom once it is more than a cent away from half', () => {
    expect(deriveSplitType({ total_amount: 100, owed_amount: 50.02 }, false)).toBe('custom');
  });

  it('calls a row where full amount is owed (100% split) custom', () => {
    expect(deriveSplitType({ total_amount: 331.26, owed_amount: 331.26 }, false)).toBe('custom');
  });

  it('calls a row that owes nothing a personal expense', () => {
    expect(deriveSplitType({ total_amount: 80, owed_amount: 0 }, false)).toBe('none');
  });

  it('treats a missing owed amount as owing nothing', () => {
    expect(deriveSplitType({ total_amount: 240, owed_amount: null }, false)).toBe('none');
  });

  it('honours the explicit custom override on a row that is otherwise exactly half', () => {
    expect(deriveSplitType({ total_amount: 100, owed_amount: 50 }, true)).toBe('custom');
  });

  it('leaves a zero-owed row as a personal expense even under the custom override', () => {
    expect(deriveSplitType({ total_amount: 80, owed_amount: 0 }, true)).toBe('none');
  });
});
