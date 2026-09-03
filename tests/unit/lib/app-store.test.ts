/**
 * The zustand app store, driven through its public actions.
 *
 * Every test calls the real action and then asserts on the resulting state and
 * on what actually reached the fake Supabase — never on which api function was
 * called. The month cache, the stale-response guard and the realtime
 * subscription are the parts that break silently in production, so they get the
 * most attention here.
 */
import { useAppStore } from '@/lib/app-store';
import type { MerchantSuggestion } from '@/lib/types';
import { fakeSupabase } from '@harness/fake-supabase';
import {
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_CASH,
  AUG_2026_TRANSACTIONS,
  JUL_2026_TRANSACTIONS,
  categoryId,
  makeTransaction,
} from '@harness/fixtures';
import { appState, seedAppStore } from '@harness/store-utils';

/**
 * Drains every pending promise. Several store actions fire fetches without
 * awaiting them — the cached-month background refresh, the initial load's date
 * bounds sync — and a macrotask boundary is the only point guaranteed to be
 * behind all of them.
 */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

/** August 2026 as api.getTransactionsByMonth returns it: date desc, then created_at desc. */
const AUG_IDS_NEWEST_FIRST = [
  'txn-aug-condo-sam',
  'txn-aug-lunch-sam',
  'txn-aug-clothes-rachel',
  'txn-aug-dinner-rachel',
  'txn-aug-grocery-rachel',
];

const JUL_IDS_NEWEST_FIRST = ['txn-jul-gas-rachel', 'txn-jul-grocery-sam'];

describe('fetchInitialData', () => {
  it('loads the whole household and the requested month on a cold start', async () => {
    await useAppStore.getState().fetchInitialData();
    await flush();

    const state = appState();
    expect(state.users.map((u) => u.name)).toEqual(['Rachel', 'Sam']);
    expect(state.accounts).toHaveLength(10);
    expect(state.categories).toHaveLength(19);
    expect(state.categoryBudgets).toHaveLength(3);
    expect(state.incomeRecords).toHaveLength(2);
    expect(idsOf(state.transactions)).toEqual(AUG_IDS_NEWEST_FIRST);
    expect(state.currentMonthKey).toBe('2026-08');
    expect(idsOf(state.monthlyCache['2026-08'])).toEqual(AUG_IDS_NEWEST_FIRST);
  });

  it('clears the loading flag once the cold start finishes', async () => {
    expect(appState().isLoading).toBe(true);

    await useAppStore.getState().fetchInitialData();
    await flush();

    expect(appState().isLoading).toBe(false);
    expect(appState().error).toBeNull();
  });

  it('picks up merchant suggestions from the background sync it kicks off', async () => {
    await useAppStore.getState().fetchInitialData();
    await flush();

    // "Costco Run" is the only merchant appearing in all three seeded months.
    expect(appState().merchantSuggestions[0]).toEqual({
      item: 'Costco Run',
      category_id: categoryId('Grocery'),
      count: 3,
    });
  });

  it('only fetches the month when the static data is already in memory', async () => {
    seedAppStore();
    fakeSupabase.clearQueryLog();

    await useAppStore.getState().fetchInitialData(2026, 7);
    await flush();

    expect(fakeSupabase.countQueries('users')).toBe(0);
    expect(fakeSupabase.countQueries('accounts')).toBe(0);
    expect(fakeSupabase.countQueries('categories')).toBe(0);
    expect(fakeSupabase.countQueries('category_budgets')).toBe(0);
    expect(fakeSupabase.countQueries('income_records')).toBe(0);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
    expect(appState().currentMonthKey).toBe('2026-07');
    expect(idsOf(appState().transactions)).toEqual(JUL_IDS_NEWEST_FIRST);
  });

  it('records the failure and stops loading when the cold start cannot reach the database', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    fakeSupabase.failNext('users', 'select', 'users table is down');

    await useAppStore.getState().fetchInitialData();
    await flush();

    expect(appState().error).toBe('users table is down');
    expect(appState().isLoading).toBe(false);
    expect(appState().users).toEqual([]);
    expect(appState().transactions).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('fetchMonthData', () => {
  it('fetches a month it has never seen and files it under the YYYY-MM key', async () => {
    seedAppStore();
    fakeSupabase.clearQueryLog();

    await useAppStore.getState().fetchMonthData(2026, 7);

    expect(appState().currentMonthKey).toBe('2026-07');
    expect(idsOf(appState().transactions)).toEqual(JUL_IDS_NEWEST_FIRST);
    expect(idsOf(appState().monthlyCache['2026-07'])).toEqual(JUL_IDS_NEWEST_FIRST);
    expect(Object.keys(appState().monthlyCache).sort()).toEqual(['2026-07', '2026-08']);
    expect(appState().isLoading).toBe(false);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('renders a cached month immediately without waiting on the network', () => {
    const stale = makeTransaction({ id: 'txn-aug-stale', date: '2026-08-03', item: 'Stale August Row' });
    seedAppStore({ transactions: [], monthlyCache: { '2026-08': [stale] } });

    // Deliberately not awaited: the cache repaint has to happen synchronously,
    // which is the whole point of the 0ms cache-hit path.
    void useAppStore.getState().fetchMonthData(2026, 8);

    expect(idsOf(appState().transactions)).toEqual(['txn-aug-stale']);
    expect(appState().currentMonthKey).toBe('2026-08');
    expect(appState().isLoading).toBe(false);
  });

  it('still refreshes a cached month in the background and updates the cache', async () => {
    const stale = makeTransaction({ id: 'txn-aug-stale', date: '2026-08-03', item: 'Stale August Row' });
    seedAppStore({ transactions: [stale], monthlyCache: { '2026-08': [stale] } });
    fakeSupabase.clearQueryLog();

    await useAppStore.getState().fetchMonthData(2026, 8);
    await flush();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
    expect(idsOf(appState().transactions)).toEqual(AUG_IDS_NEWEST_FIRST);
    expect(idsOf(appState().monthlyCache['2026-08'])).toEqual(AUG_IDS_NEWEST_FIRST);
  });

  it('does not clobber the visible month when a background response arrives after the user moved on', async () => {
    const stale = makeTransaction({ id: 'txn-aug-stale', date: '2026-08-03', item: 'Stale August Row' });
    seedAppStore({ transactions: [stale], monthlyCache: { '2026-08': [stale] } });

    // Repaint August from cache, then "navigate" to July before August's
    // background response lands — the late response must not win.
    const pending = useAppStore.getState().fetchMonthData(2026, 8);
    useAppStore.setState({ currentMonthKey: '2026-07', transactions: JUL_2026_TRANSACTIONS });
    await pending;
    await flush();

    expect(appState().currentMonthKey).toBe('2026-07');
    expect(idsOf(appState().transactions)).toEqual(idsOf(JUL_2026_TRANSACTIONS));
    // The response is not wasted though — it still freshens August's cache.
    expect(idsOf(appState().monthlyCache['2026-08'])).toEqual(AUG_IDS_NEWEST_FIRST);
  });

  it('goes back to the database for a cached month when force is set', async () => {
    const stale = makeTransaction({ id: 'txn-aug-stale', date: '2026-08-03', item: 'Stale August Row' });
    seedAppStore({ transactions: [stale], monthlyCache: { '2026-08': [stale] } });
    fakeSupabase.clearQueryLog();

    await useAppStore.getState().fetchMonthData(2026, 8, true);

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
    expect(idsOf(appState().transactions)).toEqual(AUG_IDS_NEWEST_FIRST);
    expect(idsOf(appState().monthlyCache['2026-08'])).toEqual(AUG_IDS_NEWEST_FIRST);
    expect(appState().isLoading).toBe(false);
  });

  it('keeps showing the previous month and records the error when a month fetch fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    seedAppStore();
    fakeSupabase.failNext('transactions', 'select', 'month query timed out');

    await useAppStore.getState().fetchMonthData(2026, 7);

    expect(appState().error).toBe('month query timed out');
    expect(appState().isLoading).toBe(false);
    expect(appState().monthlyCache['2026-07']).toBeUndefined();
    expect(idsOf(appState().transactions)).toEqual(idsOf(AUG_2026_TRANSACTIONS));
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('setSelectedDate', () => {
  it('loads the newly selected month', async () => {
    seedAppStore();

    useAppStore.getState().setSelectedDate(new Date(2026, 6, 1, 12, 0, 0));

    expect(appState().selectedDate.getMonth()).toBe(6);
    await flush();

    expect(appState().currentMonthKey).toBe('2026-07');
    expect(idsOf(appState().transactions)).toEqual(JUL_IDS_NEWEST_FIRST);
    expect(idsOf(appState().monthlyCache['2026-07'])).toEqual(JUL_IDS_NEWEST_FIRST);
  });
});

describe('getMatchingSuggestions', () => {
  /**
   * api.getMerchantSuggestions hands back a list already sorted by count and the
   * empty-query path trusts that order, so the fixture arrives sorted too.
   */
  const RANKED: MerchantSuggestion[] = [
    { item: 'Costco Wholesale', category_id: categoryId('Grocery'), count: 40 },
    { item: 'Loblaws', category_id: categoryId('Grocery'), count: 36 },
    { item: 'Petro-Canada', category_id: categoryId('Gas'), count: 33 },
    { item: 'Cineplex', category_id: categoryId('Entertainment'), count: 30 },
    { item: 'Starbucks', category_id: categoryId('Snack'), count: 27 },
    { item: 'Uber Eats', category_id: categoryId('Dinner'), count: 24 },
    { item: 'Presto', category_id: categoryId('Transport'), count: 21 },
    { item: 'Rogers', category_id: categoryId('Phone'), count: 18 },
    { item: 'Costco Gas Bar', category_id: categoryId('Gas'), count: 15 },
    { item: 'Metro', category_id: categoryId('Grocery'), count: 12 },
  ];

  /** "cos" matches at the start of two entries and in the middle of two others. */
  const MIXED: MerchantSuggestion[] = [
    { item: 'Kiosco Costco', count: 99 },
    { item: 'Cosmetics Depot', count: 4 },
    { item: 'Costco Wholesale', count: 40 },
    { item: 'Metro Cosmos', count: 50 },
    { item: 'Loblaws', count: 100 },
  ];

  it('offers the eight most-used merchants when the query is empty', () => {
    seedAppStore({ merchantSuggestions: RANKED });

    expect(useAppStore.getState().getMatchingSuggestions('').map((s) => s.item)).toEqual([
      'Costco Wholesale',
      'Loblaws',
      'Petro-Canada',
      'Cineplex',
      'Starbucks',
      'Uber Eats',
      'Presto',
      'Rogers',
    ]);
  });

  it('treats a whitespace-only query as an empty one', () => {
    seedAppStore({ merchantSuggestions: RANKED });

    expect(useAppStore.getState().getMatchingSuggestions('   ')).toEqual(
      useAppStore.getState().getMatchingSuggestions('')
    );
  });

  it('ranks merchants starting with the query ahead of merchants merely containing it', () => {
    seedAppStore({ merchantSuggestions: MIXED });

    // "Kiosco Costco" is by far the most used, but it only contains "cos".
    expect(useAppStore.getState().getMatchingSuggestions('cos').map((s) => s.item)).toEqual([
      'Costco Wholesale',
      'Cosmetics Depot',
      'Kiosco Costco',
      'Metro Cosmos',
    ]);
  });

  it('sorts each bucket by usage count descending', () => {
    seedAppStore({ merchantSuggestions: MIXED });

    expect(useAppStore.getState().getMatchingSuggestions('cos').map((s) => s.count)).toEqual([
      40, 4, 99, 50,
    ]);
  });

  it('drops merchants that do not match the query at all', () => {
    seedAppStore({ merchantSuggestions: MIXED });

    expect(useAppStore.getState().getMatchingSuggestions('cos').map((s) => s.item)).not.toContain(
      'Loblaws'
    );
  });

  it('caps the results at eight and keeps the eight most used', () => {
    const many: MerchantSuggestion[] = Array.from({ length: 12 }, (_, i) => ({
      item: `Alpha ${String.fromCharCode(65 + i)}`,
      count: i + 1,
    }));
    seedAppStore({ merchantSuggestions: many });

    const result = useAppStore.getState().getMatchingSuggestions('alpha');

    expect(result).toHaveLength(8);
    expect(result.map((s) => s.count)).toEqual([12, 11, 10, 9, 8, 7, 6, 5]);
  });

  it('matches regardless of the case of the query or the stored merchant', () => {
    seedAppStore({
      merchantSuggestions: [
        { item: 'STARBUCKS Reserve', count: 3 },
        { item: 'Tim Hortons', count: 9 },
      ],
    });

    expect(useAppStore.getState().getMatchingSuggestions('starb').map((s) => s.item)).toEqual([
      'STARBUCKS Reserve',
    ]);
    expect(useAppStore.getState().getMatchingSuggestions('HORT').map((s) => s.item)).toEqual([
      'Tim Hortons',
    ]);
  });

  it('derives suggestions from the loaded transactions before any have been fetched', () => {
    // Cold start / offline: merchantSuggestions is empty but a month is on screen.
    seedAppStore({
      merchantSuggestions: [],
      transactions: [
        makeTransaction({ item: 'Costco Run', category: 'Grocery' }),
        makeTransaction({ item: 'costco run', category: 'Dinner' }),
        makeTransaction({ item: 'Cineplex', category: 'Entertainment' }),
      ],
    });

    expect(useAppStore.getState().getMatchingSuggestions('')).toEqual([
      { item: 'Costco Run', category_id: categoryId('Grocery'), count: 2 },
      { item: 'Cineplex', category_id: categoryId('Entertainment'), count: 1 },
    ]);
  });

  it('ignores one-character merchant names when deriving suggestions', () => {
    seedAppStore({
      merchantSuggestions: [],
      transactions: [
        makeTransaction({ item: 'A', category: 'Other' }),
        makeTransaction({ item: 'BP', category: 'Gas' }),
      ],
    });

    expect(useAppStore.getState().getMatchingSuggestions('').map((s) => s.item)).toEqual(['BP']);
  });
});

describe('addTransaction', () => {
  it('prepends the new transaction to the list and to the month cache', () => {
    seedAppStore();
    const txn = makeTransaction({ id: 'txn-aug-new', date: '2026-08-20', item: 'Bulk Paper Towels' });

    useAppStore.getState().addTransaction(txn);

    expect(appState().transactions).toHaveLength(6);
    expect(appState().transactions[0]).toEqual(txn);
    expect(appState().monthlyCache['2026-08']).toHaveLength(6);
    expect(appState().monthlyCache['2026-08'][0]).toEqual(txn);
  });

  it('replaces the existing row instead of duplicating it when the same id comes back', () => {
    seedAppStore();
    const edited = { ...AUG_2026_TRANSACTIONS[0], item: 'Costco Run (corrected)' };

    useAppStore.getState().addTransaction(edited);

    expect(appState().transactions).toHaveLength(5);
    expect(appState().transactions.filter((t) => t.id === edited.id)).toHaveLength(1);
    expect(appState().transactions[0].item).toBe('Costco Run (corrected)');
    expect(appState().monthlyCache['2026-08']).toHaveLength(5);
    expect(appState().monthlyCache['2026-08'][0].item).toBe('Costco Run (corrected)');
  });

  it('bumps an existing merchant suggestion regardless of case and adopts the new category', () => {
    seedAppStore({
      merchantSuggestions: [
        { item: 'Costco Run', category_id: categoryId('Grocery'), count: 3 },
        { item: 'Cineplex', category_id: categoryId('Entertainment'), count: 5 },
      ],
    });

    useAppStore
      .getState()
      .addTransaction(makeTransaction({ id: 'txn-aug-new', item: 'COSTCO RUN', category: 'Home' }));

    // Re-sorted by count, and the originally stored spelling is kept.
    expect(appState().merchantSuggestions).toEqual([
      { item: 'Cineplex', category_id: categoryId('Entertainment'), count: 5 },
      { item: 'Costco Run', category_id: categoryId('Home'), count: 4 },
    ]);
  });

  it('inserts a suggestion for a merchant it has never seen', () => {
    seedAppStore({
      merchantSuggestions: [{ item: 'Cineplex', category_id: categoryId('Entertainment'), count: 5 }],
    });

    useAppStore
      .getState()
      .addTransaction(makeTransaction({ id: 'txn-aug-new', item: 'Sushi Zen', category: 'Dinner' }));

    expect(appState().merchantSuggestions).toEqual([
      { item: 'Cineplex', category_id: categoryId('Entertainment'), count: 5 },
      { item: 'Sushi Zen', category_id: categoryId('Dinner'), count: 1 },
    ]);
  });

  it('does not create a suggestion for a one-character merchant name', () => {
    seedAppStore({ merchantSuggestions: [] });

    useAppStore.getState().addTransaction(makeTransaction({ id: 'txn-aug-new', item: 'A' }));

    expect(appState().merchantSuggestions).toEqual([]);
    expect(appState().transactions[0].item).toBe('A');
  });

  it('switches selectedDate and active month when adding an expense in a different month', () => {
    seedAppStore({ currentMonthKey: '2026-07', selectedDate: new Date(2026, 6, 1, 12, 0, 0) });
    const sepTxn = makeTransaction({ id: 'txn-sep-1', date: '2026-09-01', item: 'September Supermarket' });

    useAppStore.getState().addTransaction(sepTxn);

    expect(appState().currentMonthKey).toBe('2026-09');
    expect(appState().selectedDate.getMonth()).toBe(8); // September (0-indexed 8)
    expect(appState().transactions).toHaveLength(1);
    expect(appState().transactions[0]).toEqual(sepTxn);
    expect(appState().monthlyCache['2026-09']).toHaveLength(1);
    expect(appState().monthlyCache['2026-09'][0]).toEqual(sepTxn);
  });
});

describe('updateTransactionInStore', () => {
  it('applies the edit to both the visible list and the month cache', () => {
    seedAppStore();

    useAppStore
      .getState()
      .updateTransactionInStore('txn-aug-dinner-rachel', { total_amount: 99, item: 'Omakase' });

    const inList = appState().transactions.find((t) => t.id === 'txn-aug-dinner-rachel');
    const inCache = appState().monthlyCache['2026-08'].find((t) => t.id === 'txn-aug-dinner-rachel');
    expect(inList).toMatchObject({ total_amount: 99, item: 'Omakase' });
    expect(inCache).toMatchObject({ total_amount: 99, item: 'Omakase' });
  });

  it('leaves the other transactions untouched', () => {
    seedAppStore();

    useAppStore.getState().updateTransactionInStore('txn-aug-dinner-rachel', { total_amount: 99 });

    expect(
      appState().transactions.find((t) => t.id === 'txn-aug-grocery-rachel')!.total_amount
    ).toBe(240);
    expect(appState().transactions).toHaveLength(5);
  });

  it('switches month when transaction date is moved to a different month', () => {
    seedAppStore();

    useAppStore
      .getState()
      .updateTransactionInStore('txn-aug-dinner-rachel', { date: '2026-09-05', item: 'September Dinner' });

    expect(appState().currentMonthKey).toBe('2026-09');
    expect(appState().selectedDate.getMonth()).toBe(8);
    expect(appState().monthlyCache['2026-08'].find((t) => t.id === 'txn-aug-dinner-rachel')).toBeUndefined();
    expect(appState().monthlyCache['2026-09'].find((t) => t.id === 'txn-aug-dinner-rachel')).toBeDefined();
  });

  it('changes nothing when the id is not in the current month', () => {
    seedAppStore();
    const before = appState().transactions;

    useAppStore.getState().updateTransactionInStore('txn-jul-gas-rachel', { total_amount: 1 });

    expect(appState().transactions).toEqual(before);
  });
});

describe('deleteTransaction', () => {
  it('removes the row from the list, the month cache and the database', async () => {
    seedAppStore();

    await useAppStore.getState().deleteTransaction('txn-aug-dinner-rachel');

    expect(idsOf(appState().transactions)).not.toContain('txn-aug-dinner-rachel');
    expect(appState().transactions).toHaveLength(4);
    expect(idsOf(appState().monthlyCache['2026-08'])).not.toContain('txn-aug-dinner-rachel');
    expect(fakeSupabase.rows('transactions')).toHaveLength(8);
    expect(
      fakeSupabase.rows('transactions').find((r) => r.id === 'txn-aug-dinner-rachel')
    ).toBeUndefined();
  });

  it('keeps the transaction on screen when the delete is rejected', async () => {
    seedAppStore();
    fakeSupabase.failNext('transactions', 'delete', 'row is locked');

    await expect(
      useAppStore.getState().deleteTransaction('txn-aug-dinner-rachel')
    ).rejects.toMatchObject({ message: 'row is locked' });

    expect(idsOf(appState().transactions)).toContain('txn-aug-dinner-rachel');
    expect(idsOf(appState().monthlyCache['2026-08'])).toContain('txn-aug-dinner-rachel');
    expect(fakeSupabase.rows('transactions')).toHaveLength(9);
  });
});

describe('updateAccountOrder', () => {
  it('renumbers sort_order to match the order of the ids it is given', () => {
    seedAppStore();

    useAppStore.getState().updateAccountOrder([ACCOUNT_SAM_CASH.id, ACCOUNT_SAM_AVION.id]);

    const byId = (id: string) => appState().accounts.find((a) => a.id === id)!;
    expect(byId(ACCOUNT_SAM_CASH.id).sort_order).toBe(0);
    expect(byId(ACCOUNT_SAM_AVION.id).sort_order).toBe(1);
  });

  it('leaves accounts that were not listed exactly as they were', () => {
    seedAppStore();

    useAppStore.getState().updateAccountOrder([ACCOUNT_SAM_CASH.id, ACCOUNT_SAM_AVION.id]);

    expect(appState().accounts).toHaveLength(10);
    expect(appState().accounts.find((a) => a.id === ACCOUNT_RACHEL_AVION.id)).toEqual(
      ACCOUNT_RACHEL_AVION
    );
  });
});

describe('subscribeToTransactions', () => {
  it('opens a single subscription no matter how many times it is called', async () => {
    seedAppStore();

    useAppStore.getState().subscribeToTransactions();
    useAppStore.getState().subscribeToTransactions();

    expect(fakeSupabase.channels).toHaveLength(1);

    // The observable consequence of the guard: one change causes one refetch.
    fakeSupabase.clearQueryLog();
    fakeSupabase.emitRealtimeChange('transactions');
    await flush();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('refetches the month the user is currently looking at when a change arrives', async () => {
    seedAppStore({
      selectedDate: new Date(2026, 6, 1, 12, 0, 0),
      transactions: JUL_2026_TRANSACTIONS,
    });
    useAppStore.getState().subscribeToTransactions();

    // Stands in for a write made on the other partner's device.
    fakeSupabase.insertRow(
      'transactions',
      makeTransaction({ id: 'txn-jul-remote', date: '2026-07-20', item: 'Remote Insert' })
    );
    fakeSupabase.emitRealtimeChange('transactions', 'INSERT');
    await flush();

    expect(idsOf(appState().transactions)).toContain('txn-jul-remote');
    expect(idsOf(appState().monthlyCache['2026-07'])).toContain('txn-jul-remote');
    expect(appState().currentMonthKey).toBe('2026-07');
  });

  it('stops refetching once unsubscribed', async () => {
    seedAppStore();
    useAppStore.getState().subscribeToTransactions();
    expect(fakeSupabase.channels).toHaveLength(1);

    useAppStore.getState().unsubscribeFromTransactions();

    expect(fakeSupabase.channels).toHaveLength(0);
    fakeSupabase.clearQueryLog();
    fakeSupabase.emitRealtimeChange('transactions');
    await flush();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });
});
