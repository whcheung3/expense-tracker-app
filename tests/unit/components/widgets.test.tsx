/**
 * The three dashboard widgets. None of them draw a chart, but each derives
 * something from raw rows that a refactor could quietly break: the recent list
 * resolves category/payer/account ids into names, the payee list aggregates by
 * merchant, and the settlement panel picks its copy from the net balance.
 *
 * RecentTransactionsWidget fetches for itself through `api`, so its tests run
 * against the fake database; the other two are pure props.
 */
import React from 'react';
import {
  act,
  freezeTime,
  renderScreen,
  renderWithUser,
  screen,
  settle,
  within,
} from '@harness/test-utils';
import { router } from '@harness/mocks/expo-router';
import { fakeSupabase } from '@harness/fake-supabase';
import { seedAppStore, toastState } from '@harness/store-utils';
import { RecentTransactionsWidget } from '@/components/RecentTransactionsWidget';
import {
  ACCOUNTS,
  ACCOUNT_RACHEL_AVION,
  ALL_TRANSACTIONS,
  AUG_2026_TRANSACTIONS,
  CATEGORIES,
  categoryId,
  makeTransaction,
  USERS,
  USER_RACHEL,
  USER_SAM,
} from '@harness/fixtures';
import type { Transaction } from '@/lib/types';

const AUGUST = new Date(2026, 7, 1, 12, 0, 0);

// ---------------------------------------------------------------------------
// RecentTransactionsWidget
// ---------------------------------------------------------------------------

function renderRecent(isPrivate = false) {
  return renderScreen(
    <RecentTransactionsWidget
      categories={CATEGORIES}
      users={USERS}
      accounts={ACCOUNTS}
      isPrivate={isPrivate}
    />
  );
}

/** The transaction ids of the rendered rows, top to bottom. */
function recentRowIds(): string[] {
  return Array.from(document.querySelectorAll('[data-testid^="recent-txn-"]')).map((node) =>
    (node.getAttribute('data-testid') ?? '').replace('recent-txn-', '')
  );
}

describe('RecentTransactionsWidget', () => {
  it('lists the household transactions newest first', async () => {
    await renderRecent();

    // Ordered by created_at, which the fixtures increment per transaction.
    expect(recentRowIds()).toEqual([
      'txn-aug-condo-sam',
      'txn-aug-lunch-sam',
      'txn-aug-clothes-rachel',
      'txn-aug-dinner-rachel',
      'txn-aug-grocery-rachel',
      'txn-jul-gas-rachel',
      'txn-jul-grocery-sam',
      'txn-jun-entertainment-sam',
      'txn-jun-grocery-rachel',
    ]);
  });

  it('stops at the ten most recent entries however many exist', async () => {
    const many: Transaction[] = Array.from({ length: 14 }, (_, i) =>
      makeTransaction({
        id: `txn-bulk-${i}`,
        date: '2026-08-01',
        item: `Bulk ${i}`,
        created_at: `2026-08-01T12:${String(i).padStart(2, '0')}:00.000Z`,
      })
    );
    fakeSupabase.replaceRows('transactions', many);

    await renderRecent();

    expect(recentRowIds()).toHaveLength(10);
    // The four oldest fall off the bottom.
    expect(recentRowIds()[0]).toBe('txn-bulk-13');
    expect(recentRowIds()).not.toContain('txn-bulk-3');
  });

  it('resolves the payer, the account and the category icon from their ids', async () => {
    await renderRecent();

    const row = within(screen.getByTestId('recent-txn-txn-aug-clothes-rachel'));
    expect(row.getByText('Winter Coat')).toBeInTheDocument();
    expect(row.getByText('Aug 14 • Rachel • CIBC Costco Mastercard')).toBeInTheDocument();
    expect(row.getByText('-$80.00')).toBeInTheDocument();
    // Clothes maps to the shirt icon in CATEGORY_META.
    expect(row.getByTestId('icon-shirt-outline')).toBeInTheDocument();
  });

  it('falls back to placeholder names when the ids point at nothing', async () => {
    // A legacy row whose category, payer and account have all since been removed.
    fakeSupabase.rows('transactions').push({
      id: 'txn-orphan',
      date: '2026-09-01',
      item: 'Mystery Charge',
      category_id: 'category-deleted',
      paid_by: 'user-deleted',
      account_id: 'account-deleted',
      total_amount: 25,
      owed_amount: null,
      notes: null,
      created_at: '2026-09-01T12:00:00.000Z',
      updated_at: '2026-09-01T12:00:00.000Z',
    });

    await renderRecent();

    const row = within(screen.getByTestId('recent-txn-txn-orphan'));
    expect(row.getByText('Sep 1 • User • Cash')).toBeInTheDocument();
    expect(row.getByText('-$25.00')).toBeInTheDocument();
    // Unknown categories fall back to the generic "Other" grid icon.
    expect(row.getByTestId('icon-grid-outline')).toBeInTheDocument();
  });

  it('shows the empty state when the household has no transactions', async () => {
    fakeSupabase.replaceRows('transactions', []);

    await renderRecent();

    expect(screen.getByText('No transactions recorded')).toBeInTheDocument();
    expect(recentRowIds()).toHaveLength(0);
  });

  it('shows the empty state rather than crashing when the fetch fails', async () => {
    // The widget logs and keeps its previous (empty) list; the log is silenced
    // so the expected failure does not read as test noise.
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    fakeSupabase.failAlways('transactions', 'select', 'network down');

    await renderRecent();

    expect(screen.getByText('No transactions recorded')).toBeInTheDocument();
    expect(logged).toHaveBeenCalled();
  });

  it('masks the amounts but keeps the descriptions in privacy mode', async () => {
    await renderRecent(true);

    const row = within(screen.getByTestId('recent-txn-txn-aug-condo-sam'));
    expect(row.getByText('••••')).toBeInTheDocument();
    expect(row.queryByText('-$50.00')).not.toBeInTheDocument();
    expect(row.getByText('Condo Fee')).toBeInTheDocument();
  });

  it('opens the clicked transaction on the transactions screen', async () => {
    freezeTime();
    const { user } = await renderRecent();

    await user.click(screen.getByTestId('recent-txn-txn-aug-dinner-rachel'));

    expect(router.navigate).toHaveBeenCalledWith(
      `/transactions?openId=txn-aug-dinner-rachel&ts=${Date.now()}`
    );
  });

  it('sends "View all" to the unfiltered transactions screen', async () => {
    const { user } = await renderRecent();

    await user.click(screen.getByText('View all'));

    expect(router.navigate).toHaveBeenCalledWith('/transactions');
  });

  it('refetches when the store’s transactions change', async () => {
    await renderRecent();
    fakeSupabase.clearQueryLog();

    // Adding a transaction elsewhere in the app updates the store, which is the
    // widget's cue to reload rather than show a stale list.
    fakeSupabase.rows('transactions').push({
      id: 'txn-brand-new',
      date: '2026-09-02',
      item: 'Fresh Purchase',
      category_id: categoryId('Snack'),
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_RACHEL_AVION.id,
      total_amount: 9,
      owed_amount: null,
      notes: null,
      created_at: '2026-09-02T12:00:00.000Z',
      updated_at: '2026-09-02T12:00:00.000Z',
    });
    act(() => {
      seedAppStore({ transactions: [...AUG_2026_TRANSACTIONS] });
    });
    await settle();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBeGreaterThan(0);
    expect(recentRowIds()[0]).toBe('txn-brand-new');
  });
});

