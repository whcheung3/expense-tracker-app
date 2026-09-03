/**
 * Behavioural tests for the whole Supabase surface.
 *
 * The fake client really executes these queries against in-memory tables, so
 * every assertion below is about what came back or what actually landed in the
 * database — never about which builder methods api.ts happened to call. That is
 * what keeps the suite green through a refactor of the query chain.
 */
import { api } from '@/lib/api';
import { fakeSupabase } from '@harness/fake-supabase';
import { freezeTime } from '@harness/test-utils';
import {
  ACCOUNTS,
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_RACHEL_CHEQUING,
  ACCOUNT_RACHEL_COSTCO,
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_TANGERINE,
  CATEGORIES,
  USER_RACHEL,
  USER_SAM,
  categoryId,
  makeTransaction,
  seedDb,
} from '@harness/fixtures';
import type { Transaction } from '@/lib/types';

type NewTransaction = Omit<Transaction, 'id' | 'created_at' | 'updated_at'>;

/**
 * Replaces the seeded transactions wholesale. The date-window and ordering
 * cases need a table containing exactly the rows under test — leaving the three
 * fixture months in place would quietly change every count and position.
 */
function seedTransactions(transactions: Transaction[]): void {
  fakeSupabase.reset(seedDb({ transactions }));
}

/** A transaction whose only interesting property is its date. */
function dated(id: string, date: string): Transaction {
  return makeTransaction({ id, date, created_at: `${date}T12:00:00.000Z` });
}

/** A valid insert payload; override only the field the test is about. */
function newTransaction(overrides: Partial<NewTransaction> = {}): NewTransaction {
  return {
    date: '2026-08-20',
    category_id: categoryId('Grocery'),
    item: 'Metro',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_AVION.id,
    total_amount: 42.5,
    owed_amount: null,
    notes: null,
    ...overrides,
  };
}

describe('api.getUsers', () => {
  it('returns both household members ordered by name', async () => {
    const users = await api.getUsers();

    expect(users.map((u) => u.name)).toEqual(['Rachel', 'Sam']);
  });

  it('throws when the users query fails', async () => {
    fakeSupabase.failNext('users', 'select', 'users offline');

    await expect(api.getUsers()).rejects.toMatchObject({ message: 'users offline' });
  });
});

describe('api.getAccounts', () => {
  it('returns every account ordered by sort_order', async () => {
    const accounts = await api.getAccounts();

    expect(accounts).toHaveLength(ACCOUNTS.length);
    expect(accounts.map((a) => a.sort_order)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(accounts.map((a) => a.id).sort()).toEqual(ACCOUNTS.map((a) => a.id).sort());
  });

  it('places a newly added account last, because it defaults to sort_order 99', async () => {
    await api.insertAccount({ user_id: USER_SAM.id, name: 'Brand New Card' });

    const accounts = await api.getAccounts();

    expect(accounts[accounts.length - 1]).toMatchObject({ name: 'Brand New Card', sort_order: 99 });
  });

  it('throws when the accounts query fails', async () => {
    fakeSupabase.failNext('accounts', 'select', 'accounts offline');

    await expect(api.getAccounts()).rejects.toMatchObject({ message: 'accounts offline' });
  });
});

describe('api.getCategories', () => {
  it('returns all nineteen categories in alphabetical order', async () => {
    const categories = await api.getCategories();

    const names = categories.map((c) => c.name);
    expect(names).toHaveLength(19);
    expect(names).toEqual(CATEGORIES.map((c) => c.name));
    expect(names).toEqual([...names].sort());
  });

  it('throws when the categories query fails', async () => {
    fakeSupabase.failNext('categories', 'select', 'categories offline');

    await expect(api.getCategories()).rejects.toMatchObject({ message: 'categories offline' });
  });
});

describe('api.getTransactionsByMonth', () => {
  it('returns only the requested month, newest date first', async () => {
    const august = await api.getTransactionsByMonth(2026, 8);

    expect(august.map((t) => t.date)).toEqual([
      '2026-08-25',
      '2026-08-14',
      '2026-08-14',
      '2026-08-09',
      '2026-08-02',
    ]);
  });

  it('breaks a same-date tie with the newer created_at first', async () => {
    const august = await api.getTransactionsByMonth(2026, 8);

    // Both are dated 2026-08-14; the lunch was recorded a second later, so it
    // has to lead — this is the order the transactions list renders.
    expect(august.map((t) => t.id)).toEqual([
      'txn-aug-condo-sam',
      'txn-aug-lunch-sam',
      'txn-aug-clothes-rachel',
      'txn-aug-dinner-rachel',
      'txn-aug-grocery-rachel',
    ]);
  });

  it('includes the 29th of February in a leap year and excludes the neighbouring months', async () => {
    seedTransactions([
      dated('jan-last', '2028-01-31'),
      dated('feb-first', '2028-02-01'),
      dated('feb-last', '2028-02-29'),
      dated('mar-first', '2028-03-01'),
    ]);

    const february = await api.getTransactionsByMonth(2028, 2);

    expect(february.map((t) => t.id)).toEqual(['feb-last', 'feb-first']);
  });

  it('stops at the 28th in a non-leap February', async () => {
    seedTransactions([dated('feb-28', '2027-02-28'), dated('mar-01', '2027-03-01')]);

    const february = await api.getTransactionsByMonth(2027, 2);

    expect(february.map((t) => t.id)).toEqual(['feb-28']);
  });

  it('ends a 30-day month on the 30th', async () => {
    seedTransactions([
      dated('mar-last', '2026-03-31'),
      dated('apr-first', '2026-04-01'),
      dated('apr-last', '2026-04-30'),
      dated('may-first', '2026-05-01'),
    ]);

    const april = await api.getTransactionsByMonth(2026, 4);

    expect(april.map((t) => t.id)).toEqual(['apr-last', 'apr-first']);
  });

  it('ends a 31-day month on the 31st', async () => {
    seedTransactions([
      dated('apr-last', '2026-04-30'),
      dated('may-first', '2026-05-01'),
      dated('may-last', '2026-05-31'),
      dated('jun-first', '2026-06-01'),
    ]);

    const may = await api.getTransactionsByMonth(2026, 5);

    expect(may.map((t) => t.id)).toEqual(['may-last', 'may-first']);
  });

  it('ends December on the 31st without spilling into the next year', async () => {
    seedTransactions([
      dated('dec-first', '2026-12-01'),
      dated('dec-last', '2026-12-31'),
      dated('jan-next-year', '2027-01-01'),
    ]);

    const december = await api.getTransactionsByMonth(2026, 12);

    expect(december.map((t) => t.id)).toEqual(['dec-last', 'dec-first']);
  });

  it('returns an empty list for a month with no transactions', async () => {
    await expect(api.getTransactionsByMonth(2025, 1)).resolves.toEqual([]);
  });

  it('throws when the month query fails', async () => {
    fakeSupabase.failNext('transactions', 'select', 'month lookup failed');

    await expect(api.getTransactionsByMonth(2026, 8)).rejects.toMatchObject({
      message: 'month lookup failed',
    });
  });
});

describe('api.getLatestTransactions', () => {
  it('returns every transaction newest-first when there are fewer than the limit', async () => {
    const latest = await api.getLatestTransactions();

    expect(latest).toHaveLength(9);
    expect(latest[0].id).toBe('txn-aug-condo-sam');
  });

  it('returns only as many rows as the limit allows', async () => {
    const latest = await api.getLatestTransactions(3);

    expect(latest.map((t) => t.id)).toEqual([
      'txn-aug-condo-sam',
      'txn-aug-lunch-sam',
      'txn-aug-clothes-rachel',
    ]);
  });

  it('returns nothing for a limit of zero', async () => {
    await expect(api.getLatestTransactions(0)).resolves.toEqual([]);
  });

  it('throws when the latest query fails', async () => {
    fakeSupabase.failNext('transactions', 'select', 'latest lookup failed');

    await expect(api.getLatestTransactions()).rejects.toMatchObject({
      message: 'latest lookup failed',
    });
  });
});

describe('api.searchTransactions', () => {
  it('finds transactions across all time matching the item name', async () => {
    seedTransactions([
      makeTransaction({ id: 'txn-1', item: "McDonald's Breakfast", date: '2024-03-12' }),
      makeTransaction({ id: 'txn-2', item: "McDonald's Dinner", date: '2026-08-15' }),
      makeTransaction({ id: 'txn-3', item: 'Costco Run', date: '2026-08-16' }),
    ]);

    const results = await api.searchTransactions('mcdonald');
    expect(results.map((r) => r.id)).toEqual(['txn-2', 'txn-1']);
  });

  it('finds transactions across all time matching the category name', async () => {
    seedTransactions([
      makeTransaction({ id: 'txn-1', item: 'Costco Run', category: 'Grocery', date: '2025-01-10' }),
      makeTransaction({ id: 'txn-2', item: 'Metro', category: 'Grocery', date: '2026-08-10' }),
      makeTransaction({ id: 'txn-3', item: 'Uber', category: 'Transport', date: '2026-08-12' }),
    ]);

    const results = await api.searchTransactions('grocery');
    expect(results.map((r) => r.id)).toEqual(['txn-2', 'txn-1']);
  });

  it('returns empty array when query is blank', async () => {
    await expect(api.searchTransactions('  ')).resolves.toEqual([]);
  });
});

describe('api.getTransactionById', () => {
  it('returns the matching transaction', async () => {
    const found = await api.getTransactionById('txn-aug-dinner-rachel');

    expect(found).toMatchObject({ item: 'Sushi Dinner', total_amount: 60, owed_amount: 20 });
  });

  it('returns null for an id that does not exist', async () => {
    await expect(api.getTransactionById('txn-does-not-exist')).resolves.toBeNull();
  });

  it('throws when the lookup fails', async () => {
    fakeSupabase.failNext('transactions', 'select', 'by-id lookup failed');

    await expect(api.getTransactionById('txn-aug-dinner-rachel')).rejects.toMatchObject({
      message: 'by-id lookup failed',
    });
  });
});

describe('api.getMultiMonthSummary', () => {
  it('spans the six months ending with the requested one, inclusive at both edges', async () => {
    seedTransactions([
      dated('before-window', '2026-02-28'),
      dated('window-start', '2026-03-01'),
      dated('window-end', '2026-08-31'),
      dated('after-window', '2026-09-01'),
    ]);

    const rows = await api.getMultiMonthSummary(2026, 8);

    expect(rows.map((r) => r.date).sort()).toEqual(['2026-03-01', '2026-08-31']);
  });

  it('narrows the window when a smaller month count is asked for', async () => {
    seedTransactions([
      dated('june', '2026-06-15'),
      dated('july', '2026-07-01'),
      dated('august', '2026-08-31'),
    ]);

    const rows = await api.getMultiMonthSummary(2026, 8, 2);

    expect(rows.map((r) => r.date).sort()).toEqual(['2026-07-01', '2026-08-31']);
  });

  it('rolls the window back into the previous year when the end month is early', async () => {
    seedTransactions([
      dated('too-early', '2025-08-31'),
      dated('window-start', '2025-09-01'),
      dated('window-end', '2026-02-28'),
      dated('too-late', '2026-03-01'),
    ]);

    const rows = await api.getMultiMonthSummary(2026, 2);

    expect(rows.map((r) => r.date).sort()).toEqual(['2025-09-01', '2026-02-28']);
  });

  it('returns only the five columns the comparison chart needs', async () => {
    const rows = await api.getMultiMonthSummary(2026, 8);

    expect(rows.length).toBeGreaterThan(0);
    expect(Object.keys(rows[0]).sort()).toEqual([
      'category_id',
      'date',
      'item',
      'paid_by',
      'total_amount',
    ]);
    // The chart never needs the row id, and not fetching it keeps the payload
    // small on a six-month window.
    expect(rows[0]).not.toHaveProperty('id');
  });

  it('throws when the summary query fails', async () => {
    fakeSupabase.failNext('transactions', 'select', 'summary lookup failed');

    await expect(api.getMultiMonthSummary(2026, 8)).rejects.toMatchObject({
      message: 'summary lookup failed',
    });
  });
});

describe('api.getCategoryBudgets', () => {
  it('returns every configured budget', async () => {
    const budgets = await api.getCategoryBudgets();

    expect(budgets).toHaveLength(3);
    expect(budgets.find((b) => b.category_id === categoryId('Lunch'))?.budget_amount).toBe(50);
    expect(budgets.find((b) => b.category_id === categoryId('Grocery'))?.budget_amount).toBe(500);
  });

  it('returns an empty list when no budgets are configured', async () => {
    fakeSupabase.reset(seedDb({ category_budgets: [] }));

    await expect(api.getCategoryBudgets()).resolves.toEqual([]);
  });

  it('throws when the budgets query fails', async () => {
    fakeSupabase.failNext('category_budgets', 'select', 'budgets offline');

    await expect(api.getCategoryBudgets()).rejects.toMatchObject({ message: 'budgets offline' });
  });
});

describe('api.getIncomeRecords', () => {
  it('returns income records with the most recent pay date first', async () => {
    fakeSupabase.reset(
      seedDb({
        income_records: [
          {
            id: 'income-jul',
            user_id: USER_SAM.id,
            pay_date: '2026-07-15',
            amount: 100,
            source: 'Payroll',
            notes: null,
            created_at: '2026-07-15T12:00:00.000Z',
          },
          {
            id: 'income-sep',
            user_id: USER_SAM.id,
            pay_date: '2026-09-15',
            amount: 300,
            source: 'Payroll',
            notes: null,
            created_at: '2026-09-15T12:00:00.000Z',
          },
          {
            id: 'income-aug',
            user_id: USER_RACHEL.id,
            pay_date: '2026-08-15',
            amount: 200,
            source: 'Bonus',
            notes: null,
            created_at: '2026-08-15T12:00:00.000Z',
          },
        ],
      })
    );

    const records = await api.getIncomeRecords();

    expect(records.map((r) => r.id)).toEqual(['income-sep', 'income-aug', 'income-jul']);
  });

  it('throws when the income query fails', async () => {
    fakeSupabase.failNext('income_records', 'select', 'income offline');

    await expect(api.getIncomeRecords()).rejects.toMatchObject({ message: 'income offline' });
  });
});

describe('api.getTransactions', () => {
  /** `count` rows with strictly increasing created_at, so ordering is provable. */
  function bulkTransactions(count: number): Transaction[] {
    const base = Date.UTC(2026, 7, 10, 12, 0, 0);
    return Array.from({ length: count }, (_, i) =>
      makeTransaction({
        id: `txn-bulk-${i}`,
        date: '2026-08-10',
        item: `Bulk ${i}`,
        created_at: new Date(base + i * 1000).toISOString(),
      })
    );
  }

  it('concatenates more than one page when the table is larger than a page', async () => {
    seedTransactions(bulkTransactions(1500));
    fakeSupabase.clearQueryLog();

    const all = await api.getTransactions();

    expect(all).toHaveLength(1500);
    expect(new Set(all.map((t) => t.id)).size).toBe(1500);
    // Newest created_at first, and the two pages join without a gap or a repeat.
    expect(all[0].id).toBe('txn-bulk-1499');
    expect(all[999].id).toBe('txn-bulk-500');
    expect(all[1000].id).toBe('txn-bulk-499');
  });

  it('stops requesting pages as soon as one comes back short', async () => {
    seedTransactions(bulkTransactions(1500));
    fakeSupabase.clearQueryLog();

    await api.getTransactions();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(2);
  });

  it('stops after an empty page when the row count is an exact multiple of the page size', async () => {
    seedTransactions(bulkTransactions(1000));
    fakeSupabase.clearQueryLog();

    const all = await api.getTransactions();

    expect(all).toHaveLength(1000);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(2);
  });

  it('needs only one page for a table smaller than the page size', async () => {
    fakeSupabase.clearQueryLog();

    const all = await api.getTransactions();

    expect(all).toHaveLength(9);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('still returns a full page when the limit is smaller, because the limit only caps how many pages it asks for', async () => {
    seedTransactions(bulkTransactions(1500));
    fakeSupabase.clearQueryLog();

    const all = await api.getTransactions(500);

    expect(all).toHaveLength(1000);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('throws when a page fails to load', async () => {
    fakeSupabase.failNext('transactions', 'select', 'paging failed');

    await expect(api.getTransactions()).rejects.toMatchObject({ message: 'paging failed' });
  });
});

describe('api.insertTransaction', () => {
  it('stores the new transaction and returns the stored row', async () => {
    const created = await api.insertTransaction(
      newTransaction({ item: 'Sobeys', total_amount: 61.25, owed_amount: 30 })
    );

    expect(created).toMatchObject({ item: 'Sobeys', total_amount: 61.25, owed_amount: 30 });
    expect(created.id).toBeTruthy();

    const stored = fakeSupabase.rows('transactions').find((row) => row.id === created.id);
    expect(stored).toMatchObject({
      item: 'Sobeys',
      total_amount: 61.25,
      owed_amount: 30,
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_AVION.id,
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(10);
  });

  it('keeps a null owed_amount as the 50/50 marker rather than coercing it', async () => {
    const created = await api.insertTransaction(newTransaction({ owed_amount: null }));

    expect(created.owed_amount).toBeNull();
  });

  it('makes the new transaction visible to the very next read', async () => {
    await api.insertTransaction(newTransaction({ date: '2026-08-20', item: 'Sobeys' }));

    const august = await api.getTransactionsByMonth(2026, 8);

    expect(august.map((t) => t.item)).toContain('Sobeys');
  });

  it('leaves nothing behind when the insert fails', async () => {
    fakeSupabase.failNext('transactions', 'insert', 'insert rejected');

    await expect(api.insertTransaction(newTransaction())).rejects.toMatchObject({
      message: 'insert rejected',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(9);
  });

  it('invalidates the memoised date bounds so a later month becomes reachable', async () => {
    freezeTime();
    expect(await api.getDateBounds()).toMatchObject({ endYear: 2026, endMonth: 8 });

    await api.insertTransaction(newTransaction({ date: '2026-12-05' }));

    expect(await api.getDateBounds()).toMatchObject({ endYear: 2026, endMonth: 12 });
  });

  it('invalidates the memoised merchant suggestions so the new item can be suggested', async () => {
    freezeTime();
    const before = await api.getMerchantSuggestions();
    expect(before.map((s) => s.item)).not.toContain('Brand New Cafe');

    await api.insertTransaction(newTransaction({ item: 'Brand New Cafe' }));

    const after = await api.getMerchantSuggestions();
    expect(after.map((s) => s.item)).toContain('Brand New Cafe');
  });
});

describe('api.updateTransaction', () => {
  it('applies the change to the stored row and returns it', async () => {
    const updated = await api.updateTransaction('txn-aug-dinner-rachel', {
      item: 'Omakase Dinner',
      total_amount: 180,
    });

    expect(updated).toMatchObject({ item: 'Omakase Dinner', total_amount: 180 });

    const stored = fakeSupabase.rows('transactions').find((r) => r.id === 'txn-aug-dinner-rachel');
    expect(stored).toMatchObject({ item: 'Omakase Dinner', total_amount: 180 });
  });

  it('leaves the fields it was not given untouched', async () => {
    await api.updateTransaction('txn-aug-dinner-rachel', { total_amount: 180 });

    const stored = fakeSupabase.rows('transactions').find((r) => r.id === 'txn-aug-dinner-rachel');
    expect(stored).toMatchObject({ item: 'Sushi Dinner', owed_amount: 20, date: '2026-08-09' });
  });

  it('updates only the targeted row', async () => {
    await api.updateTransaction('txn-aug-dinner-rachel', { total_amount: 180 });

    const others = fakeSupabase
      .rows('transactions')
      .filter((r) => r.id !== 'txn-aug-dinner-rachel');
    expect(others.map((r) => r.total_amount)).toEqual([240, 80, 100, 50, 180, 70, 210, 45]);
  });

  it('throws when the id matches no row, because a single row was required', async () => {
    await expect(
      api.updateTransaction('txn-does-not-exist', { total_amount: 1 })
    ).rejects.toMatchObject({ code: 'PGRST116' });
  });

  it('throws when the update fails', async () => {
    fakeSupabase.failNext('transactions', 'update', 'update rejected');

    await expect(
      api.updateTransaction('txn-aug-dinner-rachel', { total_amount: 180 })
    ).rejects.toMatchObject({ message: 'update rejected' });
  });
});

describe('api.deleteTransaction', () => {
  it('removes the transaction from the database', async () => {
    await api.deleteTransaction('txn-aug-dinner-rachel');

    expect(fakeSupabase.rows('transactions')).toHaveLength(8);
    expect(fakeSupabase.rows('transactions').map((r) => r.id)).not.toContain(
      'txn-aug-dinner-rachel'
    );
  });

  it('resolves without removing anything when the id matches no row', async () => {
    await expect(api.deleteTransaction('txn-does-not-exist')).resolves.toBeUndefined();

    expect(fakeSupabase.rows('transactions')).toHaveLength(9);
  });

  it('throws and keeps the row when the delete fails', async () => {
    fakeSupabase.failNext('transactions', 'delete', 'delete rejected');

    await expect(api.deleteTransaction('txn-aug-dinner-rachel')).rejects.toMatchObject({
      message: 'delete rejected',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(9);
  });
});

describe('api.insertAccount', () => {
  it('defaults a new account to a credit card at the end of the list', async () => {
    const created = await api.insertAccount({ user_id: USER_SAM.id, name: 'New Amex' });

    expect(created).toMatchObject({ name: 'New Amex', type: 'credit', sort_order: 99 });

    const stored = fakeSupabase.rows('accounts').find((a) => a.id === created.id);
    expect(stored).toMatchObject({ user_id: USER_SAM.id, type: 'credit', sort_order: 99 });
    expect(fakeSupabase.rows('accounts')).toHaveLength(ACCOUNTS.length + 1);
  });

  it('honours an explicit type and sort_order', async () => {
    const created = await api.insertAccount({
      user_id: USER_RACHEL.id,
      name: 'Simplii Chequing',
      type: 'debit',
      sort_order: 2,
    });

    expect(created).toMatchObject({ type: 'debit', sort_order: 2 });
  });

  it('keeps an explicit sort_order of 0 instead of falling back to 99', async () => {
    const created = await api.insertAccount({
      user_id: USER_RACHEL.id,
      name: 'Front Card',
      sort_order: 0,
    });

    expect(created.sort_order).toBe(0);
  });

  it('throws and stores nothing when the insert fails', async () => {
    fakeSupabase.failNext('accounts', 'insert', 'account insert rejected');

    await expect(
      api.insertAccount({ user_id: USER_SAM.id, name: 'New Amex' })
    ).rejects.toMatchObject({ message: 'account insert rejected' });
    expect(fakeSupabase.rows('accounts')).toHaveLength(ACCOUNTS.length);
  });
});

describe('api.deleteAccount', () => {
  it('removes only the requested account', async () => {
    await api.deleteAccount(ACCOUNT_RACHEL_ION.id);

    const ids = fakeSupabase.rows('accounts').map((a) => a.id);
    expect(ids).toHaveLength(ACCOUNTS.length - 1);
    expect(ids).not.toContain(ACCOUNT_RACHEL_ION.id);
    expect(ids).toContain(ACCOUNT_RACHEL_AVION.id);
  });

  it('resolves without removing anything when the id matches no account', async () => {
    await expect(api.deleteAccount('account-does-not-exist')).resolves.toBeUndefined();

    expect(fakeSupabase.rows('accounts')).toHaveLength(ACCOUNTS.length);
  });

  it('throws and keeps the account when the delete fails', async () => {
    fakeSupabase.failNext('accounts', 'delete', 'account delete rejected');

    await expect(api.deleteAccount(ACCOUNT_RACHEL_ION.id)).rejects.toMatchObject({
      message: 'account delete rejected',
    });
    expect(fakeSupabase.rows('accounts')).toHaveLength(ACCOUNTS.length);
  });
});

describe('api.setDefaultAccount', () => {
  it('moves the chosen account to the front of the list', async () => {
    await api.setDefaultAccount(ACCOUNT_SAM_TANGERINE.id, USER_SAM.id);

    const stored = fakeSupabase.rows('accounts').find((a) => a.id === ACCOUNT_SAM_TANGERINE.id);
    expect(stored?.sort_order).toBe(0);
  });

  it('does not demote the account that used to be first', async () => {
    await api.setDefaultAccount(ACCOUNT_SAM_TANGERINE.id, USER_SAM.id);

    // The write only promotes; nothing renumbers the rest, so two of Sam's
    // cards now share sort_order 0 until the next explicit reorder.
    const previous = fakeSupabase.rows('accounts').find((a) => a.id === ACCOUNT_SAM_AVION.id);
    expect(previous?.sort_order).toBe(0);
  });

  it('leaves the accounts belonging to the other household member alone', async () => {
    await api.setDefaultAccount(ACCOUNT_SAM_TANGERINE.id, USER_SAM.id);

    const rachel = fakeSupabase.rows('accounts').filter((a) => a.user_id === USER_RACHEL.id);
    expect(rachel.map((a) => a.sort_order)).toEqual([0, 1, 2, 3, 4]);
  });

  it('throws when the update fails', async () => {
    fakeSupabase.failNext('accounts', 'update', 'default update rejected');

    await expect(
      api.setDefaultAccount(ACCOUNT_SAM_TANGERINE.id, USER_SAM.id)
    ).rejects.toMatchObject({ message: 'default update rejected' });
  });
});

describe('api.batchUpdateAccountOrder', () => {
  it('renumbers every account by its position when no current order is supplied', async () => {
    fakeSupabase.clearQueryLog();

    await api.batchUpdateAccountOrder([
      ACCOUNT_RACHEL_COSTCO.id,
      ACCOUNT_RACHEL_ION.id,
      ACCOUNT_RACHEL_AVION.id,
    ]);

    const byId = (id: string) => fakeSupabase.rows('accounts').find((a) => a.id === id)?.sort_order;
    expect(byId(ACCOUNT_RACHEL_COSTCO.id)).toBe(0);
    expect(byId(ACCOUNT_RACHEL_ION.id)).toBe(1);
    expect(byId(ACCOUNT_RACHEL_AVION.id)).toBe(2);
    expect(fakeSupabase.countQueries('accounts', 'update')).toBe(3);
  });

  it('writes only the accounts whose position actually changed', async () => {
    fakeSupabase.clearQueryLog();

    // Swapping the first two leaves Costco at index 2, where it already sits,
    // so a drag-and-drop of one card must not rewrite the whole list.
    await api.batchUpdateAccountOrder(
      [ACCOUNT_RACHEL_ION.id, ACCOUNT_RACHEL_AVION.id, ACCOUNT_RACHEL_COSTCO.id],
      ACCOUNTS
    );

    expect(fakeSupabase.countQueries('accounts', 'update')).toBe(2);

    const byId = (id: string) => fakeSupabase.rows('accounts').find((a) => a.id === id)?.sort_order;
    expect(byId(ACCOUNT_RACHEL_ION.id)).toBe(0);
    expect(byId(ACCOUNT_RACHEL_AVION.id)).toBe(1);
    expect(byId(ACCOUNT_RACHEL_COSTCO.id)).toBe(2);
  });

  it('issues no query at all when the requested order is already the stored one', async () => {
    fakeSupabase.clearQueryLog();

    await api.batchUpdateAccountOrder(
      [
        ACCOUNT_RACHEL_AVION.id,
        ACCOUNT_RACHEL_ION.id,
        ACCOUNT_RACHEL_COSTCO.id,
        ACCOUNT_RACHEL_CHEQUING.id,
      ],
      ACCOUNTS
    );

    expect(fakeSupabase.countQueries('accounts', 'update')).toBe(0);
  });

  it('writes an id that is missing from the current list rather than skipping it', async () => {
    fakeSupabase.clearQueryLog();

    await api.batchUpdateAccountOrder(
      [ACCOUNT_RACHEL_AVION.id, 'account-added-elsewhere'],
      ACCOUNTS
    );

    expect(fakeSupabase.countQueries('accounts', 'update')).toBe(1);
  });

  it('does nothing for an empty list', async () => {
    fakeSupabase.clearQueryLog();

    await api.batchUpdateAccountOrder([], ACCOUNTS);

    expect(fakeSupabase.countQueries('accounts')).toBe(0);
  });

  it('resolves without throwing when a reorder write fails, since it never inspects the result', async () => {
    fakeSupabase.failAlways('accounts', 'update', 'reorder rejected');

    await expect(
      api.batchUpdateAccountOrder([ACCOUNT_RACHEL_ION.id, ACCOUNT_RACHEL_AVION.id], ACCOUNTS)
    ).resolves.toBeUndefined();

    // The caller gets no signal, so the stored order is still the old one.
    const stored = fakeSupabase.rows('accounts').find((a) => a.id === ACCOUNT_RACHEL_ION.id);
    expect(stored?.sort_order).toBe(1);
  });
});

describe('api.getDateBounds', () => {
  it('reports the month of the newest transaction as the end bound', async () => {
    freezeTime();

    await expect(api.getDateBounds()).resolves.toEqual({
      startYear: 2021,
      startMonth: 8,
      endYear: 2026,
      endMonth: 8,
    });
  });

  it('falls back to September 2026 when there are no transactions at all', async () => {
    freezeTime();
    seedTransactions([]);

    await expect(api.getDateBounds()).resolves.toEqual({
      startYear: 2021,
      startMonth: 8,
      endYear: 2026,
      endMonth: 9,
    });
  });

  it('answers a second call from the cache instead of querying again', async () => {
    freezeTime();
    const first = await api.getDateBounds();
    fakeSupabase.clearQueryLog();

    const second = await api.getDateBounds();

    expect(second).toEqual(first);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });

  it('still uses the cache just under the five minute window', async () => {
    freezeTime();
    await api.getDateBounds();
    fakeSupabase.clearQueryLog();

    jest.advanceTimersByTime(299_999);
    await api.getDateBounds();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });

  it('queries again once the five minute window has passed', async () => {
    freezeTime();
    await api.getDateBounds();
    fakeSupabase.clearQueryLog();

    jest.advanceTimersByTime(300_001);
    await api.getDateBounds();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('re-reads the bounds when force is set, even inside the cache window', async () => {
    freezeTime();
    await api.getDateBounds();
    // A new transaction can extend the range, so the pull-to-refresh path has to
    // be able to bypass the memo.
    fakeSupabase.rows('transactions').push(dated('txn-later', '2027-03-04'));
    fakeSupabase.clearQueryLog();

    const forced = await api.getDateBounds(true);

    expect(forced).toMatchObject({ endYear: 2027, endMonth: 3 });
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
  });

  it('returns the documented fallback instead of throwing when the query fails', async () => {
    freezeTime();
    fakeSupabase.failNext('transactions', 'select', 'bounds lookup failed');

    await expect(api.getDateBounds()).resolves.toEqual({
      startYear: 2021,
      startMonth: 8,
      endYear: 2026,
      endMonth: 9,
    });
  });

  it('caches the fallback after a failed lookup, so the next call does not retry', async () => {
    freezeTime();
    fakeSupabase.failNext('transactions', 'select', 'bounds lookup failed');
    await api.getDateBounds();
    fakeSupabase.clearQueryLog();

    const second = await api.getDateBounds();

    expect(second).toMatchObject({ endYear: 2026, endMonth: 9 });
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });
});

describe('api.getMerchantSuggestions', () => {
  it('counts how often each merchant has been used', async () => {
    freezeTime();

    const suggestions = await api.getMerchantSuggestions();

    // "Costco Run" appears in all three seeded months.
    expect(suggestions[0]).toEqual({
      item: 'Costco Run',
      category_id: categoryId('Grocery'),
      count: 3,
    });
  });

  it('merges merchants that differ only by letter case, keeping the newest spelling', async () => {
    freezeTime();
    seedTransactions([
      makeTransaction({ id: 'm1', date: '2026-08-20', item: 'Costco Run', category: 'Grocery' }),
      makeTransaction({ id: 'm2', date: '2026-08-19', item: 'costco run', category: 'Grocery' }),
      makeTransaction({ id: 'm3', date: '2026-08-18', item: 'COSTCO RUN', category: 'Home' }),
    ]);

    const suggestions = await api.getMerchantSuggestions();

    expect(suggestions).toEqual([
      { item: 'Costco Run', category_id: categoryId('Grocery'), count: 3 },
    ]);
  });

  it('suggests the category a merchant is filed under most often', async () => {
    freezeTime();
    seedTransactions([
      makeTransaction({ id: 'c1', date: '2026-08-20', item: 'Tim Hortons', category: 'Snack' }),
      makeTransaction({ id: 'c2', date: '2026-08-19', item: 'Tim Hortons', category: 'Lunch' }),
      makeTransaction({ id: 'c3', date: '2026-08-18', item: 'Tim Hortons', category: 'Lunch' }),
    ]);

    const suggestions = await api.getMerchantSuggestions();

    expect(suggestions).toEqual([
      { item: 'Tim Hortons', category_id: categoryId('Lunch'), count: 3 },
    ]);
  });

  it('skips items shorter than two characters', async () => {
    freezeTime();
    seedTransactions([
      makeTransaction({ id: 'x1', date: '2026-08-20', item: 'A' }),
      makeTransaction({ id: 'x2', date: '2026-08-19', item: '  ' }),
      makeTransaction({ id: 'x3', date: '2026-08-18', item: 'BB' }),
    ]);

    const suggestions = await api.getMerchantSuggestions();

    expect(suggestions.map((s) => s.item)).toEqual(['BB']);
  });

  it('lists the most frequently used merchants first', async () => {
    freezeTime();
    seedTransactions([
      makeTransaction({ id: 'f1', date: '2026-08-20', item: 'Alpha Cafe' }),
      makeTransaction({ id: 'f2', date: '2026-08-19', item: 'Gamma Deli' }),
      makeTransaction({ id: 'f3', date: '2026-08-18', item: 'Gamma Deli' }),
      makeTransaction({ id: 'f4', date: '2026-08-17', item: 'Beta Market' }),
      makeTransaction({ id: 'f5', date: '2026-08-16', item: 'Beta Market' }),
      makeTransaction({ id: 'f6', date: '2026-08-15', item: 'Beta Market' }),
    ]);

    const suggestions = await api.getMerchantSuggestions();

    expect(suggestions.map((s) => s.item)).toEqual(['Beta Market', 'Gamma Deli', 'Alpha Cafe']);
    expect(suggestions.map((s) => s.count)).toEqual([3, 2, 1]);
  });

  it('answers a second call from the cache instead of querying again', async () => {
    freezeTime();
    const first = await api.getMerchantSuggestions();
    fakeSupabase.clearQueryLog();

    const second = await api.getMerchantSuggestions();

    expect(second).toEqual(first);
    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });

  it('still uses the cache just under the ten minute window', async () => {
    freezeTime();
    await api.getMerchantSuggestions();
    fakeSupabase.clearQueryLog();

    jest.advanceTimersByTime(599_999);
    await api.getMerchantSuggestions();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(0);
  });

  it('queries again once the ten minute window has passed', async () => {
    freezeTime();
    await api.getMerchantSuggestions();
    fakeSupabase.rows('transactions').push(
      makeTransaction({ id: 'late', date: '2026-08-21', item: 'Late Bakery' })
    );
    fakeSupabase.clearQueryLog();

    jest.advanceTimersByTime(600_001);
    const refreshed = await api.getMerchantSuggestions();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBe(1);
    expect(refreshed.map((s) => s.item)).toContain('Late Bakery');
  });

  it('returns an empty list instead of throwing when the query fails', async () => {
    freezeTime();
    fakeSupabase.failNext('transactions', 'select', 'suggestion lookup failed');

    await expect(api.getMerchantSuggestions()).resolves.toEqual([]);
  });

  it('does not cache the empty result of a failed lookup', async () => {
    freezeTime();
    fakeSupabase.failNext('transactions', 'select', 'suggestion lookup failed');
    expect(await api.getMerchantSuggestions()).toEqual([]);

    const retry = await api.getMerchantSuggestions();

    expect(retry.map((s) => s.item)).toContain('Costco Run');
  });

  it('returns an empty list when there are no transactions to learn from', async () => {
    freezeTime();
    seedTransactions([]);

    await expect(api.getMerchantSuggestions()).resolves.toEqual([]);
  });
});
