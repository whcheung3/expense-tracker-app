/**
 * Add Expense — app/(tabs)/add.tsx.
 *
 * One screen doing two jobs: it records a brand new expense and it edits an
 * existing one, and which job it is doing is decided by a single `editId` route
 * param. Most of what is asserted here is about the seams between those two
 * modes — the smart defaults that must not fire while editing, the guards that
 * stop a half-loaded edit from overwriting a real row, and the fact that a
 * background store refresh landing mid-typing must leave the form alone.
 *
 * Writes are checked against fakeSupabase.rows('transactions') rather than a
 * spy, so the assertions survive any refactor of how the screen reaches the DB.
 */
import React from 'react';
import {
  act,
  freezeTime,
  renderScreen,
  screen,
  settle,
  userEvent,
} from '@harness/test-utils';
import PayScreen from '@app/(tabs)/add';
import { fakeSupabase, type Row } from '@harness/fake-supabase';
import { appState, seedAppStore, toastState, type AppStoreSeed } from '@harness/store-utils';
import { mockSearchParams, navigationMock, router } from '@harness/mocks/expo-router';
import {
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_RACHEL_COSTCO,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_TANGERINE,
  ACCOUNTS,
  AUG_2026_TRANSACTIONS,
  categoryId,
  makeTransaction,
  USER_RACHEL,
  USER_SAM,
} from '@harness/fixtures';
import { api } from '@/lib/api';

jest.setTimeout(45000);

/** The user-event instance renderScreen hands back. */
type User = ReturnType<typeof userEvent.setup>;

/** Rows the standard seed starts with, so "did anything get written" is exact. */
const SEEDED_ROW_COUNT = 9;

async function mountAddScreen(seed: AppStoreSeed = {}) {
  seedAppStore(seed);
  return renderScreen(<PayScreen />);
}

function amountInput(): HTMLInputElement {
  return screen.getByTestId('amount-input') as HTMLInputElement;
}

function itemInput(): HTMLInputElement {
  return screen.getByTestId('smart-item-input') as HTMLInputElement;
}

function customSplitInput(): HTMLInputElement {
  return screen.getByTestId('custom-split-input') as HTMLInputElement;
}

/** The account ids the card carousel is currently offering, in display order. */
function offeredAccountIds(): string[] {
  return screen
    .getAllByTestId(/^account-card-/)
    .map((el) => el.getAttribute('data-testid')!.replace('account-card-', ''));
}

async function save(user: User): Promise<void> {
  await user.click(screen.getByTestId('save-expense'));
  await settle();
}

/** The one row the screen just wrote, found by the item name the test typed. */
function insertedRow(item: string): Row | undefined {
  return fakeSupabase.rows('transactions').find((r) => r.item === item);
}

function rowById(id: string): Row | undefined {
  return fakeSupabase.rows('transactions').find((r) => r.id === id);
}

/** Fills the two free-text fields every successful save needs. */
async function fillRequired(user: User, item: string, amount: string): Promise<void> {
  await user.type(itemInput(), item);
  await user.type(amountInput(), amount);
}

beforeEach(() => {
  // The screen stamps `new Date()` into the default date and the whole suite
  // would otherwise change behaviour depending on the day it runs.
  freezeTime();
});

describe('Add Expense — new expense defaults', () => {
  it('preselects Rachel as the payer, her primary card and Grocery', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_AVION.id,
      category_id: categoryId('Grocery'),
    });
  });

  it('picks the payer default card by lowest sort_order rather than list position', async () => {
    // Promote a card that sits fifth in the fixture list. If the screen just
    // took the first account it found for Rachel it would still pick Avion.
    const promoted = { ...ACCOUNT_RACHEL_COSTCO, sort_order: -5 };
    const reordered = ACCOUNTS.map((a) => (a.id === promoted.id ? promoted : a));
    fakeSupabase.rows('accounts').find((a) => a.id === promoted.id)!.sort_order = -5;

    const { user } = await mountAddScreen({ accounts: reordered });

    await fillRequired(user, 'Farm Boy Run', '20');
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({
      account_id: ACCOUNT_RACHEL_COSTCO.id,
    });
  });

  it("defaults the date to today and shows it in both the ISO and friendly form", async () => {
    const { user } = await mountAddScreen();

    expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-08-15');
    expect(screen.getByText('Saturday, August 15, 2026')).toBeInTheDocument();

    await fillRequired(user, 'Farm Boy Run', '20');
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({ date: '2026-08-15' });
  });

  it('labels the primary action "Save Expense" when there is nothing to edit', async () => {
    await mountAddScreen();

    expect(screen.getByTestId('save-expense')).toHaveTextContent('Save Expense');
  });
});

describe('Add Expense — amount input sanitising', () => {
  it('strips letters as they are typed', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), 'ab12cd.5xy');

    expect(amountInput()).toHaveValue('12.5');
  });

  it('keeps only the first decimal point', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), '12.3.4');

    expect(amountInput()).toHaveValue('12.34');
  });

  it('refuses a third decimal place', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), '12.345');

    expect(amountInput()).toHaveValue('12.34');
  });

  it('allows entering a negative amount for refunds or returns', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), '-5');

    expect(amountInput()).toHaveValue('-5');
  });

  it('applies the same sanitising rules to the custom split field', async () => {
    const { user } = await mountAddScreen();

    await user.click(screen.getByTestId('split-custom'));
    await user.type(customSplitInput(), '1a2.3.4');

    expect(customSplitInput()).toHaveValue('12.34');

    await user.clear(customSplitInput());
    await user.type(customSplitInput(), '9.999');

    expect(customSplitInput()).toHaveValue('9.99');
  });

  it('shows the running half-share once an amount is present', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), '84.50');

    expect(screen.getByText('$42.25 each')).toBeInTheDocument();
  });
});

describe('Add Expense — payer and account list', () => {
  it('offers only the selected payer\'s accounts', async () => {
    const { user } = await mountAddScreen();

    expect(offeredAccountIds()).toEqual([
      'account-rachel-avion',
      'account-rachel-ion',
      'account-rachel-costco',
      'account-rachel-chequing',
      'account-rachel-cash',
    ]);

    await user.click(screen.getByTestId(`payer-${USER_SAM.id}`));

    expect(offeredAccountIds()).toEqual([
      'account-sam-avion',
      'account-sam-passport',
      'account-sam-tangerine',
      'account-sam-chequing',
      'account-sam-cash',
    ]);
  });

  it('swaps to the new payer\'s primary card when the payer changes', async () => {
    const { user } = await mountAddScreen();

    await user.click(screen.getByTestId(`payer-${USER_SAM.id}`));
    await fillRequired(user, 'Ramen Run', '30');
    await save(user);

    expect(insertedRow('Ramen Run')).toMatchObject({
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_AVION.id,
    });
  });

  it('records the card the user picks instead of the payer default', async () => {
    const { user } = await mountAddScreen();

    await user.click(screen.getByTestId(`payer-${USER_SAM.id}`));
    await user.click(screen.getByTestId(`account-card-${ACCOUNT_SAM_TANGERINE.id}`));
    await fillRequired(user, 'Ramen Run', '30');
    await save(user);

    expect(insertedRow('Ramen Run')).toMatchObject({
      account_id: ACCOUNT_SAM_TANGERINE.id,
    });
  });
});

describe('Add Expense — save validation', () => {
  it('refuses to save without a description', async () => {
    const { user } = await mountAddScreen();

    await user.type(amountInput(), '20');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Please fill all required fields',
      type: 'error',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
  });

  it('refuses to save without an amount', async () => {
    const { user } = await mountAddScreen();

    await user.type(itemInput(), 'Farm Boy Run');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Please fill all required fields',
      type: 'error',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
  });

  it('rejects a lone decimal point, which parses to NaN rather than a number', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '.');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Please enter a valid amount',
      type: 'error',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
  });

  it('accepts a zero amount expense', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Promo', '0.00');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Expense recorded successfully!',
      type: 'success',
    });
    expect(insertedRow('Farm Boy Promo')).toMatchObject({ total_amount: 0 });
  });

  it('accepts a negative amount for refunds or rebates', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Amazon Return', '-45.50');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Expense recorded successfully!',
      type: 'success',
    });
    expect(insertedRow('Amazon Return')).toMatchObject({ total_amount: -45.5 });
  });

  it('rejects a custom split larger than the total', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '50');
    await user.click(screen.getByTestId('split-custom'));
    await user.type(customSplitInput(), '80');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Invalid custom split amount',
      type: 'error',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
  });

  it('rejects an empty custom split', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '50');
    await user.click(screen.getByTestId('split-custom'));
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Invalid custom split amount',
      type: 'error',
    });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
  });

  it('accepts a custom split exactly equal to the total', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '50');
    await user.click(screen.getByTestId('split-custom'));
    await user.type(customSplitInput(), '50');
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({ owed_amount: 50 });
  });
});

describe('Add Expense — a successful save', () => {
  it('writes a 50/50 expense with half the total owed and the matching note', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await save(user);

    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT + 1);
    expect(insertedRow('Farm Boy Run')).toMatchObject({
      item: 'Farm Boy Run',
      total_amount: 84.5,
      owed_amount: 42.25,
      notes: '50/50 Split',
      date: '2026-08-15',
      category_id: categoryId('Grocery'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_AVION.id,
    });
  });

  it('writes a personal expense with nothing owed', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await user.click(screen.getByTestId('split-none'));
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({
      owed_amount: 0,
      notes: 'Personal expense',
    });
  });

  it('writes a custom split with exactly the amount that was entered', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '40');
    await user.click(screen.getByTestId('split-custom'));
    await user.type(customSplitInput(), '12.50');
    await save(user);

    expect(insertedRow('Farm Boy Run')).toMatchObject({
      total_amount: 40,
      owed_amount: 12.5,
      notes: 'Custom split',
    });
  });

  it('announces the save, puts the new expense in the store and leaves for Transactions', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Expense recorded successfully!',
      type: 'success',
    });

    const stored = appState().transactions.find((t) => t.item === 'Farm Boy Run');
    expect(stored).toMatchObject({ total_amount: 84.5, owed_amount: 42.25 });
    expect(appState().monthlyCache['2026-08']).toContainEqual(stored);

    expect(router.replace).toHaveBeenCalledWith('/transactions');
  });

  it('clears the description and amount so the next expense starts blank', async () => {
    const { user } = await mountAddScreen();

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await save(user);

    expect(itemInput()).toHaveValue('');
    expect(amountInput()).toHaveValue('');
  });

  it('surfaces the database error and stays on the screen when the insert fails', async () => {
    const { user } = await mountAddScreen();
    fakeSupabase.failNext('transactions', 'insert', 'connection reset');

    await fillRequired(user, 'Farm Boy Run', '84.50');
    await save(user);

    expect(toastState()).toMatchObject({ message: 'connection reset', type: 'error' });
    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
    expect(router.replace).not.toHaveBeenCalled();
    // The form keeps what the user typed so the save can simply be retried.
    expect(itemInput()).toHaveValue('Farm Boy Run');
  });
});

describe('Add Expense — edit mode', () => {
  it('seeds every field from the transaction being edited', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });

    await mountAddScreen();

    expect(itemInput()).toHaveValue('Sushi Dinner');
    expect(amountInput()).toHaveValue('60');
    expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-08-09');
    expect(offeredAccountIds()).toEqual([
      'account-rachel-avion',
      'account-rachel-ion',
      'account-rachel-costco',
      'account-rachel-chequing',
      'account-rachel-cash',
    ]);
    expect(screen.getByTestId('save-expense')).toHaveTextContent('Save Changes');
  });

  it('does not shift the date back a day when it seeds the form', async () => {
    // txn.date is a plain 'yyyy-MM-dd' string; parsing it with new Date() would
    // read it as UTC midnight and render 2026-08-01 in America/Toronto.
    mockSearchParams({ editId: 'txn-aug-grocery-rachel' });

    await mountAddScreen();

    expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-08-02');
    expect(screen.getByText('Sunday, August 2, 2026')).toBeInTheDocument();
  });

  it('derives a personal split from an owed amount of zero', async () => {
    mockSearchParams({ editId: 'txn-aug-clothes-rachel' });

    await mountAddScreen();

    expect(screen.getByText('Personal (0 owed)')).toBeInTheDocument();
    expect(screen.queryByTestId('custom-split-input')).not.toBeInTheDocument();
  });

  it('derives an even split when the owed amount is exactly half the total', async () => {
    const evenSplit = makeTransaction({
      id: 'txn-aug-half',
      date: '2026-08-12',
      item: 'Hydro Bill',
      category: 'Hydro & Water',
      total_amount: 80,
      owed_amount: 40,
    });
    mockSearchParams({ editId: evenSplit.id });

    await mountAddScreen({ transactions: [...AUG_2026_TRANSACTIONS, evenSplit] });

    expect(screen.getByText('$40.00 each')).toBeInTheDocument();
    expect(screen.queryByTestId('custom-split-input')).not.toBeInTheDocument();
  });

  it('derives a custom split and preloads the owed amount', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });

    await mountAddScreen();

    expect(customSplitInput()).toHaveValue('20');
    expect(screen.getByText('$20 owed')).toBeInTheDocument();
  });

  it('reopens a legacy null-owed 50/50 expense as a custom split with a blank share', async () => {
    // The even branch keys off `owed_amount === total / 2`, and a row that
    // stores a 50/50 split as NULL matches neither that nor the zero check, so
    // it lands on custom with nothing to prefill.
    mockSearchParams({ editId: 'txn-aug-lunch-sam' });

    await mountAddScreen();

    expect(customSplitInput()).toHaveValue('');
    expect(screen.getByText('$0.00 owed')).toBeInTheDocument();
  });

  it('updates the existing row instead of inserting a new one', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });
    const { user } = await mountAddScreen();
    fakeSupabase.clearQueryLog();

    await user.clear(amountInput());
    await user.type(amountInput(), '75');
    await save(user);

    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT);
    expect(fakeSupabase.countQueries('transactions', 'insert')).toBe(0);
    expect(fakeSupabase.countQueries('transactions', 'update')).toBe(1);
    expect(rowById('txn-aug-dinner-rachel')).toMatchObject({
      item: 'Sushi Dinner',
      total_amount: 75,
      owed_amount: 20,
      notes: 'Custom split',
      date: '2026-08-09',
    });
  });

  it('announces the update, refreshes the store row and leaves for Transactions', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });
    const { user } = await mountAddScreen();

    await user.clear(amountInput());
    await user.type(amountInput(), '75');
    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Expense updated successfully!',
      type: 'success',
    });
    expect(appState().transactions.find((t) => t.id === 'txn-aug-dinner-rachel')).toMatchObject({
      total_amount: 75,
    });
    expect(router.replace).toHaveBeenCalledWith('/transactions');
  });

  it('surfaces the database error and stays on the screen when the update fails', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });
    const { user } = await mountAddScreen();
    fakeSupabase.failNext('transactions', 'update', 'row is locked');

    await save(user);

    expect(toastState()).toMatchObject({ message: 'row is locked', type: 'error' });
    expect(rowById('txn-aug-dinner-rachel')).toMatchObject({ total_amount: 60 });
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('Add Expense — editing a transaction outside the loaded month', () => {
  it('fetches the expense directly when it is not in the loaded month', async () => {
    // July is not the selected month, so the store never loaded this row — the
    // screen has to go and get it rather than sit on a defaults-filled form.
    const getById = jest.spyOn(api, 'getTransactionById');
    mockSearchParams({ editId: 'txn-jul-gas-rachel' });

    await mountAddScreen({ transactions: AUG_2026_TRANSACTIONS });

    expect(getById).toHaveBeenCalledWith('txn-jul-gas-rachel');
    expect(itemInput()).toHaveValue('Petro-Canada');
    expect(amountInput()).toHaveValue('70');
    expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-07-18');
  });

  it('saves the fetched expense back to its own row', async () => {
    // Only exists in the database, never in the loaded month — so the save has
    // to go through the row the screen fetched, not through the store.
    const julyRow = makeTransaction({
      id: 'txn-jul-izakaya-rachel',
      date: '2026-07-20',
      item: 'Kinka Izakaya',
      category: 'Dinner',
      total_amount: 70,
      owed_amount: 30,
    });
    fakeSupabase.rows('transactions').push(julyRow);

    mockSearchParams({ editId: julyRow.id });
    const { user } = await mountAddScreen({ transactions: AUG_2026_TRANSACTIONS });

    await user.clear(amountInput());
    await user.type(amountInput(), '95');
    await save(user);

    expect(fakeSupabase.rows('transactions')).toHaveLength(SEEDED_ROW_COUNT + 1);
    expect(rowById(julyRow.id)).toMatchObject({
      item: 'Kinka Izakaya',
      total_amount: 95,
      owed_amount: 30,
      date: '2026-07-20',
    });
  });

  it('warns and drops the edit when the expense no longer exists', async () => {
    mockSearchParams({ editId: 'txn-deleted-elsewhere' });

    await mountAddScreen({ transactions: AUG_2026_TRANSACTIONS });

    expect(toastState()).toMatchObject({
      message: 'Could not find the expense to edit',
      type: 'error',
    });
    expect(navigationMock.setParams).toHaveBeenCalledWith({ editId: undefined });
  });

  it('warns and drops the edit when the lookup itself fails', async () => {
    // failAlways, not failNext: the seeding effect re-runs (and re-fetches) each
    // time a background refresh replaces the accounts or categories array, so a
    // single-shot failure would be swallowed by an already-cancelled attempt.
    fakeSupabase.failAlways('transactions', 'select', 'gateway timeout');
    mockSearchParams({ editId: 'txn-jul-gas-rachel' });

    await mountAddScreen({ transactions: AUG_2026_TRANSACTIONS });

    expect(toastState()).toMatchObject({
      message: 'Could not load the expense to edit',
      type: 'error',
    });
    expect(navigationMock.setParams).toHaveBeenCalledWith({ editId: undefined });
  });
});

describe('Add Expense — guards against losing data', () => {
  it('refuses to save while the expense being edited is still loading', async () => {
    // A mid-edit reload: the route still carries editId but the store has not
    // finished fetching, so the form holds defaults, not the real row.
    mockSearchParams({ editId: 'txn-aug-lunch-sam' });
    const { user } = await mountAddScreen({ transactions: [], isLoading: true });

    await save(user);

    expect(toastState()).toMatchObject({
      message: 'Still loading the expense to edit — please wait a moment',
      type: 'error',
    });
    expect(fakeSupabase.countQueries('transactions', 'update')).toBe(0);
    expect(fakeSupabase.countQueries('transactions', 'insert')).toBe(0);
    expect(rowById('txn-aug-lunch-sam')).toMatchObject({ total_amount: 100 });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('saves normally once the transaction being edited has landed in the store', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });
    const { user } = await mountAddScreen({ transactions: [], isLoading: true });

    // The fetch the screen was waiting on lands.
    await act(async () => {
      seedAppStore();
    });
    await settle();

    expect(itemInput()).toHaveValue('Sushi Dinner');

    await user.clear(amountInput());
    await user.type(amountInput(), '120');
    await save(user);

    expect(rowById('txn-aug-dinner-rachel')).toMatchObject({ total_amount: 120 });
    expect(toastState()).toMatchObject({ message: 'Expense updated successfully!' });
  });

  it('keeps the payer, card and category the user picked when accounts refresh underneath', async () => {
    const { user } = await mountAddScreen();

    await user.click(screen.getByTestId(`payer-${USER_SAM.id}`));
    await user.click(screen.getByTestId(`account-card-${ACCOUNT_SAM_TANGERINE.id}`));
    await user.click(screen.getByTestId(`category-pill-${categoryId('Dinner')}`));

    // A focus/refresh cycle replaces the accounts and categories arrays; the
    // defaults effect re-runs with brand new identities and must not reset the
    // picks back to Rachel / her Avion / Grocery.
    await act(async () => {
      await appState().refreshAccounts();
      await appState().refreshCategories();
    });
    await settle();

    await fillRequired(user, 'Ramen Run', '30');
    await save(user);

    expect(insertedRow('Ramen Run')).toMatchObject({
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_TANGERINE.id,
      category_id: categoryId('Dinner'),
    });
  });

  it('keeps an edited amount when the transactions list refreshes underneath', async () => {
    mockSearchParams({ editId: 'txn-aug-dinner-rachel' });
    const { user } = await mountAddScreen();

    await user.clear(amountInput());
    await user.type(amountInput(), '75');

    // Re-seeding the same row from the server must not re-apply it over the top
    // of what the user has typed.
    await act(async () => {
      await appState().refreshTransactions();
    });
    await settle();

    expect(amountInput()).toHaveValue('75');

    await save(user);

    expect(rowById('txn-aug-dinner-rachel')).toMatchObject({ total_amount: 75 });
  });
});
