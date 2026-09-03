/**
 * The Transactions tab: a filter/sort/group pipeline over the selected month,
 * an expandable detail row per transaction, and delete + edit actions.
 *
 * Everything here is asserted through the rendered list — which rows survive
 * the filters, which headings they sit under, which panel is open — and, for
 * deletes, against the fake database, so a refactor of the internals keeps
 * these tests honest.
 */
import React from 'react';
import TransactionsScreen from '@app/(tabs)/transactions';
import { fakeSupabase } from '@harness/fake-supabase';
import {
  ACCOUNT_RACHEL_ION,
  USER_SAM,
  categoryId,
  makeTransaction,
  seedDb,
} from '@harness/fixtures';
import { mockSearchParams, router } from '@harness/mocks/expo-router';
import { seedAppStore, toastState } from '@harness/store-utils';
import {
  act,
  advanceTimers,
  freezeTime,
  renderScreen,
  screen,
  settle,
  within,
} from '@harness/test-utils';

jest.setTimeout(45000);

// The five August 2026 fixtures, by the ids the rows carry.
const GROCERY = 'txn-aug-grocery-rachel'; // Costco Run   240.00  Rachel  50/50
const DINNER = 'txn-aug-dinner-rachel'; //  Sushi Dinner   60.00  Rachel  owed 20
const CLOTHES = 'txn-aug-clothes-rachel'; // Winter Coat   80.00  Rachel  owed 0
const LUNCH = 'txn-aug-lunch-sam'; //        Ramen Lunch  100.00  Sam     50/50
const CONDO = 'txn-aug-condo-sam'; //        Condo Fee     50.00  Sam     owed 50

const ROW_PREFIX = 'transaction-row-';

/** Ids of the transaction rows on screen, in the order they are rendered. */
function rowIds(scope: HTMLElement = document.body): string[] {
  return within(scope)
    .queryAllByTestId(new RegExp(`^${ROW_PREFIX}`))
    .map((row) => row.getAttribute('data-testid')!.slice(ROW_PREFIX.length));
}

/** The date (or ranking) headings, top to bottom. */
function groupHeadings(): string[] {
  return screen.queryAllByTestId('transaction-group-header').map((node) => node.textContent ?? '');
}

/** The rows filed under one heading, so grouping can be asserted per group. */
function rowIdsUnder(heading: string): string[] {
  return rowIds(screen.getByTestId(`transaction-group-${heading}`));
}

function searchBox(): HTMLElement {
  return screen.getByPlaceholderText(/Search transactions/i);
}

/**
 * A category name labels two controls — the quick-filter chip up top and the
 * sidebar checkbox row. Only the chip carries a testID, so the sidebar row is
 * the match without one.
 */
function sidebarFilter(name: string): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  const row = matches.find((node) => !node.hasAttribute('data-testid'));
  if (!row) throw new Error(`no sidebar filter row named "${name}"`);
  return row;
}

/**
 * The confirm dialog renders through RN's Modal into a body portal and has no
 * testID; its Delete button is the only one on screen without one (a row's own
 * Delete action is tagged).
 */
function confirmDeleteButton(): HTMLElement {
  const matches = screen.getAllByRole('button', { name: 'Delete' });
  const confirm = matches.find((node) => !node.hasAttribute('data-testid'));
  if (!confirm) throw new Error('the delete confirmation dialog is not open');
  return confirm;
}

/** The dialog's item summary card, anchored by the amount line only it renders. */
function deleteSummary(amountLine: string): HTMLElement {
  return screen.getByText(amountLine).parentElement!;
}

type User = Awaited<ReturnType<typeof renderScreen>>['user'];

async function expandRow(user: User, id: string): Promise<HTMLElement> {
  await user.click(screen.getByTestId(`transaction-toggle-${id}`));
  return screen.getByTestId(`transaction-detail-${id}`);
}

async function chooseSort(user: User, option: string): Promise<void> {
  await user.click(screen.getByTestId('transactions-sort-trigger'));
  await user.click(screen.getByTestId(`sort-option-${option}`));
}

/** Re-renders with whatever route params were just installed. */
async function rerenderScreen(rerender: (ui: React.ReactElement) => void): Promise<void> {
  await act(async () => {
    rerender(<TransactionsScreen />);
  });
  await settle();
}

describe('TransactionsScreen', () => {
  beforeEach(() => {
    // The screen schedules a scroll-into-view 250ms after a deep link and the
    // month bar auto-centres itself after 50ms; faking the clock keeps both
    // under the test's control instead of leaking past the assertions.
    freezeTime();
    seedAppStore();
  });

  describe('loading and empty states', () => {
    it('shows the loading card instead of any rows while the month is still loading', async () => {
      seedAppStore({ isLoading: true });

      await renderScreen(<TransactionsScreen />);

      expect(screen.getByText('Loading transactions...')).toBeInTheDocument();
      expect(rowIds()).toEqual([]);
    });

    it('offers a reset when no transaction matches the filters', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'kayak');

      expect(screen.getByText('No transactions found')).toBeInTheDocument();
      expect(rowIds()).toEqual([]);
      expect(screen.getByRole('button', { name: 'Reset Filters' })).toBeInTheDocument();
    });
  });

  describe('searching', () => {
    it('keeps only the transaction whose item name matches the search', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'sushi');

      expect(rowIds()).toEqual([DINNER]);
      expect(screen.getByText('Sushi Dinner')).toBeInTheDocument();
    });

    it('keeps the transaction visible when the search matches its category name', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      // "Costco Run" is filed under Grocery — the word appears nowhere in the
      // item name, so a hit here can only have come from the category lookup.
      await user.type(searchBox(), 'grocery');

      expect(rowIds()).toEqual([GROCERY]);
    });

    it('matches the category name regardless of the case that was typed', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'GROCERY');

      expect(rowIds()).toEqual([GROCERY]);
    });

    it('limits search to the selected month by default', async () => {
      fakeSupabase.reset(
        seedDb({
          transactions: [
            makeTransaction({ id: 'txn-2024-mcd', item: "McDonald's Lunch", date: '2024-04-10' }),
            makeTransaction({ id: 'txn-2026-mcd', item: "McDonald's Dinner", date: '2026-08-15' }),
            makeTransaction({ id: 'txn-other', item: 'Costco Run', date: '2026-08-16' }),
          ],
        })
      );

      const { user } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'mcdonald');

      // Limited to August 2026
      expect(rowIds()).toEqual(['txn-2026-mcd']);
      expect(screen.getByText("McDonald's Dinner")).toBeInTheDocument();
      expect(screen.queryByText("McDonald's Lunch")).not.toBeInTheDocument();

      // Clicking Search All in the banner expands search to all-time
      await act(async () => {
        await user.click(screen.getByTestId('search-all-time-btn'));
      });
      await settle(10);

      expect(rowIds()).toEqual(['txn-2026-mcd', 'txn-2024-mcd']);
      expect(screen.getByText("McDonald's Lunch")).toBeInTheDocument();
    });

    it('clears the search and every filter from the empty-state Reset button', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'kayak');
      await user.click(screen.getByTestId('category-filter-Dinner'));
      expect(screen.getByText('No transactions found')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Reset Filters' }));

      expect(rowIds()).toHaveLength(5);
      expect(searchBox()).toHaveValue('');
    });
  });

  describe('category quick filter', () => {
    it('keeps only the transactions in the chosen quick category', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(screen.getByTestId('category-filter-Lunch'));

      expect(rowIds()).toEqual([LUNCH]);
    });

    it('brings every transaction back when the All chip is chosen again', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(screen.getByTestId('category-filter-Lunch'));
      await user.click(screen.getByTestId('category-filter-All'));

      expect(rowIds()).toHaveLength(5);
    });
  });

  describe('sidebar filters', () => {
    it('keeps the transactions of every ticked category', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Grocery'));
      await user.click(sidebarFilter('Lunch'));

      expect(rowIds().sort()).toEqual([GROCERY, LUNCH].sort());
    });

    it('drops a category again when its row is ticked twice', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Grocery'));
      await user.click(sidebarFilter('Grocery'));

      expect(rowIds()).toHaveLength(5);
    });

    it('keeps only the transactions paid with the ticked account', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('ION+ Visa'));

      expect(rowIds()).toEqual([DINNER]);
    });

    it('keeps only the transactions paid by the ticked household member', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Sam'));

      expect(rowIds()).toEqual([CONDO, LUNCH]);
    });

    it('requires a transaction to satisfy the payer and the category at once', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Sam'));
      await user.click(sidebarFilter('Condo'));

      expect(rowIds()).toEqual([CONDO]);
    });

    it('shows nothing when the search and the filters have no transaction in common', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      // Winter Coat is Rachel's, so pairing it with Sam can only be empty.
      await user.type(searchBox(), 'coat');
      await user.click(sidebarFilter('Sam'));

      expect(rowIds()).toEqual([]);
      expect(screen.getByText('No transactions found')).toBeInTheDocument();
    });
  });

  describe('sorting and grouping', () => {
    it('groups the month under day headings, newest day first, by default', async () => {
      await renderScreen(<TransactionsScreen />);

      expect(groupHeadings()).toEqual([
        'August 25, 2026',
        'August 14, 2026',
        'August 9, 2026',
        'August 2, 2026',
      ]);
      expect(rowIdsUnder('August 25, 2026')).toEqual([CONDO]);
      expect(rowIdsUnder('August 14, 2026').sort()).toEqual([CLOTHES, LUNCH].sort());
      expect(rowIdsUnder('August 2, 2026')).toEqual([GROCERY]);
    });

    it('reverses the day headings when sorting by oldest first', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await chooseSort(user, 'date_asc');

      expect(groupHeadings()).toEqual([
        'August 2, 2026',
        'August 9, 2026',
        'August 14, 2026',
        'August 25, 2026',
      ]);
      expect(rowIdsUnder('August 9, 2026')).toEqual([DINNER]);
    });

    it('collapses the days into one ranked group when sorting by highest amount', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await chooseSort(user, 'amount_desc');

      expect(groupHeadings()).toEqual(['Ranked by Amount (Highest First)']);
      expect(rowIds()).toEqual([GROCERY, LUNCH, CLOTHES, DINNER, CONDO]);
    });

    it('ranks the cheapest transaction first when sorting by lowest amount', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await chooseSort(user, 'amount_asc');

      expect(groupHeadings()).toEqual(['Ranked by Amount (Lowest First)']);
      expect(rowIds()).toEqual([CONDO, DINNER, CLOTHES, LUNCH, GROCERY]);
    });

    it('ranks only what survived the filters', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Sam'));
      await chooseSort(user, 'amount_desc');

      expect(groupHeadings()).toEqual(['Ranked by Amount (Highest First)']);
      expect(rowIds()).toEqual([LUNCH, CONDO]);
    });
  });

  describe('expanding a row', () => {
    it('opens the detail panel of the row that was pressed', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, DINNER);

      expect(screen.getByTestId(`transaction-detail-${DINNER}`)).toBeInTheDocument();
      expect(screen.queryByTestId(`transaction-detail-${GROCERY}`)).not.toBeInTheDocument();
    });

    it('keeps only one row expanded at a time', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, DINNER);
      await expandRow(user, GROCERY);

      expect(screen.getByTestId(`transaction-detail-${GROCERY}`)).toBeInTheDocument();
      expect(screen.queryByTestId(`transaction-detail-${DINNER}`)).not.toBeInTheDocument();
    });

    it('collapses the row when it is pressed a second time', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, DINNER);
      await user.click(screen.getByTestId(`transaction-toggle-${DINNER}`));

      expect(screen.queryByTestId(`transaction-detail-${DINNER}`)).not.toBeInTheDocument();
    });

    it('details the category, payer, account, split type and amount owed', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      const detail = await expandRow(user, DINNER);

      expect(within(detail).getByText('Dinner')).toBeInTheDocument();
      expect(within(detail).getByText('Rachel')).toBeInTheDocument();
      expect(within(detail).getByText('ION+ Visa')).toBeInTheDocument();
      expect(within(detail).getByText('Custom Split')).toBeInTheDocument();
      expect(within(detail).getByText('$20.00 CAD')).toBeInTheDocument();
    });

    it('calls a null owed amount an even split of half the total', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      const detail = await expandRow(user, GROCERY);

      expect(within(detail).getByText('50/50 Even Split')).toBeInTheDocument();
      expect(within(detail).getByText('$120.00 CAD')).toBeInTheDocument();
    });

    it('calls a zero owed amount a personal expense', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      const detail = await expandRow(user, CLOTHES);

      expect(within(detail).getByText('Mine Only')).toBeInTheDocument();
      expect(within(detail).getByText('$0.00 CAD (Personal)')).toBeInTheDocument();
    });

    it('calls an owed amount equal to the total a full custom split', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      const detail = await expandRow(user, CONDO);

      expect(within(detail).getByText('Custom Split (100%)')).toBeInTheDocument();
      expect(within(detail).getByText('$50.00 CAD (Full)')).toBeInTheDocument();
    });
  });

  describe('editing', () => {
    it('navigates to the add screen in edit mode for the expanded transaction', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, DINNER);
      await user.click(screen.getByTestId(`transaction-edit-${DINNER}`));

      expect(router.navigate).toHaveBeenCalledWith(`/add?editId=${DINNER}`);
    });
  });

  describe('deleting', () => {
    it('asks for confirmation and names the transaction being deleted', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, GROCERY);
      await user.click(screen.getByTestId(`transaction-delete-${GROCERY}`));

      expect(screen.getByText('Delete Expense?')).toBeInTheDocument();
      expect(within(deleteSummary('$240.00 CAD')).getByText('Costco Run')).toBeInTheDocument();
    });

    it('leaves the transaction alone when the dialog is cancelled', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, GROCERY);
      await user.click(screen.getByTestId(`transaction-delete-${GROCERY}`));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await settle();

      expect(screen.queryByText('Delete Expense?')).not.toBeInTheDocument();
      expect(rowIds()).toContain(GROCERY);
      expect(fakeSupabase.rows('transactions').map((t) => t.id)).toContain(GROCERY);
    });

    it('removes the transaction from the list and the database once confirmed', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);

      await expandRow(user, GROCERY);
      await user.click(screen.getByTestId(`transaction-delete-${GROCERY}`));
      await user.click(confirmDeleteButton());
      await settle();

      expect(rowIds()).not.toContain(GROCERY);
      expect(screen.queryByText('Costco Run')).not.toBeInTheDocument();
      expect(fakeSupabase.rows('transactions').map((t) => t.id)).not.toContain(GROCERY);
      expect(toastState()).toMatchObject({
        message: 'Transaction deleted',
        type: 'info',
        visible: true,
      });
    });

    it('keeps the row and reports an error when the delete fails', async () => {
      const { user } = await renderScreen(<TransactionsScreen />);
      fakeSupabase.failNext('transactions', 'delete', 'network down');

      await expandRow(user, GROCERY);
      await user.click(screen.getByTestId(`transaction-delete-${GROCERY}`));
      await user.click(confirmDeleteButton());
      await settle();

      expect(rowIds()).toContain(GROCERY);
      expect(fakeSupabase.rows('transactions').map((t) => t.id)).toContain(GROCERY);
      expect(toastState()).toMatchObject({
        message: 'Failed to delete transaction',
        type: 'error',
        visible: true,
      });
    });
  });

  describe('deep links', () => {
    it('expands the requested transaction and clears every active filter', async () => {
      const { user, rerender } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'kayak');
      await user.click(screen.getByTestId('category-filter-Dinner'));
      expect(rowIds()).toEqual([]);

      mockSearchParams({ openId: GROCERY, ts: '1' });
      await rerenderScreen(rerender);
      // The row is scrolled into view a quarter-second later; drain it here so
      // the timer cannot fire against an unmounted tree.
      await advanceTimers(250);

      expect(searchBox()).toHaveValue('');
      expect(rowIds()).toHaveLength(5);
      expect(screen.getByTestId(`transaction-detail-${GROCERY}`)).toBeInTheDocument();
    });

    it('applies only the category filter when arriving with filterCategory', async () => {
      const { user, rerender } = await renderScreen(<TransactionsScreen />);

      await user.type(searchBox(), 'kayak');

      mockSearchParams({ filterCategory: categoryId('Grocery'), ts: '2' });
      await rerenderScreen(rerender);

      expect(searchBox()).toHaveValue('');
      expect(rowIds()).toEqual([GROCERY]);
    });

    it('applies only the payer filter when arriving with filterUser', async () => {
      const { user, rerender } = await renderScreen(<TransactionsScreen />);

      await user.click(screen.getByTestId('category-filter-Dinner'));
      expect(rowIds()).toEqual([DINNER]);

      mockSearchParams({ filterUser: USER_SAM.id, ts: '3' });
      await rerenderScreen(rerender);

      expect(rowIds()).toEqual([CONDO, LUNCH]);
    });

    it('applies only the account filter when arriving with filterAccount', async () => {
      const { user, rerender } = await renderScreen(<TransactionsScreen />);

      await user.click(sidebarFilter('Sam'));
      expect(rowIds()).toEqual([CONDO, LUNCH]);

      mockSearchParams({ filterAccount: ACCOUNT_RACHEL_ION.id, ts: '4' });
      await rerenderScreen(rerender);

      expect(rowIds()).toEqual([DINNER]);
    });
  });
});
