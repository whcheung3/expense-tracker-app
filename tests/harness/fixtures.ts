/**
 * Deterministic household data for the whole suite.
 *
 * Shapes mirror database/init.sql exactly (including the `owed_amount`
 * three-state convention: NULL = 50/50, 0 = no split, a number = custom).
 * Nothing here is real household data — the names match the two seeded users in
 * init.sql because `resolveHousehold` anchors on the name "Sam", and the card
 * names match `CARD_THEMES` so the theme heuristics are exercised for real.
 *
 * IDs are readable strings rather than UUIDs on purpose: a failing assertion
 * reads `account-rachel-avion`, not a hex blob.
 */
import type {
  Account,
  Category,
  CategoryBudget,
  IncomeRecord,
  Transaction,
  User,
} from '@/lib/types';
import type { FakeDb } from './fake-supabase';

// ---------------------------------------------------------------------------
// Users — "Sam" is `me` per PRIMARY_USER_NAME, "Rachel" is the partner.
// ---------------------------------------------------------------------------

export const USER_SAM: User = {
  id: 'user-sam',
  name: 'Sam',
  created_at: '2021-08-01T00:00:00.000Z',
};

export const USER_RACHEL: User = {
  id: 'user-rachel',
  name: 'Rachel',
  created_at: '2021-08-01T00:00:00.000Z',
};

/** Ordered the way `api.getUsers()` returns them (`.order('name')`). */
export const USERS: User[] = [USER_RACHEL, USER_SAM];

// ---------------------------------------------------------------------------
// Categories — the 19 seeded in init.sql, sorted by name like api.getCategories().
// ---------------------------------------------------------------------------

const CATEGORY_NAMES = [
  'Bank',
  'Car',
  'Clothes',
  'Condo',
  'Cosmetics',
  'Dinner',
  'Electronic',
  'Entertainment',
  'Gas',
  'Grocery',
  'Home',
  'Hydro & Water',
  'Lunch',
  'Membership',
  'Other',
  'Phone',
  'Snack',
  'Transport',
  'Travel',
] as const;

export type CategoryName = (typeof CATEGORY_NAMES)[number];

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export const CATEGORIES: Category[] = CATEGORY_NAMES.map((name) => ({
  id: `category-${slug(name)}`,
  name,
  created_at: '2021-08-01T00:00:00.000Z',
}));

const CATEGORY_BY_NAME = new Map(CATEGORIES.map((c) => [c.name, c]));

/** `categoryId('Grocery')` -> 'category-grocery'. Throws on a typo, by design. */
export function categoryId(name: CategoryName): string {
  const category = CATEGORY_BY_NAME.get(name);
  if (!category) throw new Error(`fixtures: no category named "${name}"`);
  return category.id;
}

// ---------------------------------------------------------------------------
// Accounts — sort_order 0 is the primary/front card for that user.
// ---------------------------------------------------------------------------

function account(
  id: string,
  userId: string,
  name: string,
  type: Account['type'],
  sortOrder: number,
  themeKey?: string
): Account {
  return {
    id,
    user_id: userId,
    name,
    type,
    theme_key: themeKey ?? null,
    bank_name: null,
    card_type: null,
    network: null,
    sort_order: sortOrder,
    is_default: sortOrder === 0,
    created_at: '2021-08-01T00:00:00.000Z',
  };
}

export const ACCOUNT_RACHEL_AVION = account(
  'account-rachel-avion',
  USER_RACHEL.id,
  'Avion Visa Platinum',
  'credit',
  0,
  'rbc_avion_plat'
);
export const ACCOUNT_RACHEL_ION = account(
  'account-rachel-ion',
  USER_RACHEL.id,
  'ION+ Visa',
  'credit',
  1,
  'rbc_ion_plus'
);
/** Deliberately has no theme_key, so getCardMetadata's name heuristic is exercised. */
export const ACCOUNT_RACHEL_COSTCO = account(
  'account-rachel-costco',
  USER_RACHEL.id,
  'CIBC Costco Mastercard',
  'credit',
  2
);
export const ACCOUNT_RACHEL_CHEQUING = account(
  'account-rachel-chequing',
  USER_RACHEL.id,
  'RBC Royal Bank Debit Card',
  'debit',
  3,
  'rbc_debit'
);
export const ACCOUNT_RACHEL_CASH = account(
  'account-rachel-cash',
  USER_RACHEL.id,
  'Cash',
  'cash',
  4,
  'blank_white'
);

export const ACCOUNT_SAM_AVION = account(
  'account-sam-avion',
  USER_SAM.id,
  'Avion Visa Infinite',
  'credit',
  0,
  'rbc_avion_vi'
);
export const ACCOUNT_SAM_PASSPORT = account(
  'account-sam-passport',
  USER_SAM.id,
  'Passport Visa Infinite+',
  'credit',
  1,
  'scotia_passport_vi'
);
/** No theme_key either — name heuristic should land on tangerine_mc. */
export const ACCOUNT_SAM_TANGERINE = account(
  'account-sam-tangerine',
  USER_SAM.id,
  'Tangerine Money-Back Mastercard',
  'credit',
  2
);
export const ACCOUNT_SAM_CHEQUING = account(
  'account-sam-chequing',
  USER_SAM.id,
  'ScotiaCard Debit',
  'debit',
  3,
  'scotiacard_debit'
);
export const ACCOUNT_SAM_CASH = account(
  'account-sam-cash',
  USER_SAM.id,
  'Cash',
  'cash',
  4,
  'blank_white'
);

/** Ordered by sort_order, like api.getAccounts(). */
export const ACCOUNTS: Account[] = [
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_SAM_AVION,
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_PASSPORT,
  ACCOUNT_RACHEL_COSTCO,
  ACCOUNT_SAM_TANGERINE,
  ACCOUNT_RACHEL_CHEQUING,
  ACCOUNT_SAM_CHEQUING,
  ACCOUNT_RACHEL_CASH,
  ACCOUNT_SAM_CASH,
];

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

let txnSeq = 0;

export interface TxnOverrides {
  id?: string;
  date?: string;
  item?: string;
  category?: CategoryName;
  category_id?: string;
  paid_by?: string;
  account_id?: string;
  total_amount?: number;
  /** null = 50/50 split, 0 = personal, number = custom owed to the payer. */
  owed_amount?: number | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

/**
 * Builds one transaction with sane defaults. Every field a test cares about is
 * overridable; everything else stays stable so unrelated assertions don't move.
 */
export function makeTransaction(overrides: TxnOverrides = {}): Transaction {
  txnSeq += 1;
  const date = overrides.date ?? '2026-08-10';
  const createdAt = overrides.created_at ?? `${date}T12:00:${String(txnSeq % 60).padStart(2, '0')}.000Z`;
  return {
    id: overrides.id ?? `txn-${txnSeq}`,
    date,
    category_id: overrides.category_id ?? categoryId(overrides.category ?? 'Grocery'),
    item: overrides.item ?? 'Costco Run',
    paid_by: overrides.paid_by ?? USER_RACHEL.id,
    account_id: overrides.account_id ?? ACCOUNT_RACHEL_AVION.id,
    total_amount: overrides.total_amount ?? 100,
    owed_amount: overrides.owed_amount === undefined ? null : overrides.owed_amount,
    notes: overrides.notes ?? null,
    created_at: createdAt,
    updated_at: overrides.updated_at ?? createdAt,
  };
}

/** Resets the auto-increment used by makeTransaction, for stable ids per test. */
export function resetTransactionSeq(): void {
  txnSeq = 0;
}

/**
 * August 2026 — the store's default month. Chosen so the settlement is
 * non-trivial and every split shape is represented:
 *
 *   Rachel paid 240.00 + 60.00(custom 20) + 80.00(personal)  -> owed to Rachel 140.00
 *   Sam    paid 100.00 + 50.00(custom 50)                    -> owed to Sam    100.00
 *   net (from Sam's perspective, `me`) = owedToPartner - owedToMe = 140 - 100 = 40
 *   => Sam owes Rachel $40.00
 */
export const AUG_2026_TRANSACTIONS: Transaction[] = [
  makeTransaction({
    id: 'txn-aug-grocery-rachel',
    date: '2026-08-02',
    item: 'Costco Run',
    category: 'Grocery',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_AVION.id,
    total_amount: 240,
    owed_amount: null, // 50/50 -> 120 owed to Rachel
  }),
  makeTransaction({
    id: 'txn-aug-dinner-rachel',
    date: '2026-08-09',
    item: 'Sushi Dinner',
    category: 'Dinner',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_ION.id,
    total_amount: 60,
    owed_amount: 20, // custom -> 20 owed to Rachel
  }),
  makeTransaction({
    id: 'txn-aug-clothes-rachel',
    date: '2026-08-14',
    item: 'Winter Coat',
    category: 'Clothes',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_COSTCO.id,
    total_amount: 80,
    owed_amount: 0, // personal -> nothing owed
  }),
  makeTransaction({
    id: 'txn-aug-lunch-sam',
    date: '2026-08-14',
    item: 'Ramen Lunch',
    category: 'Lunch',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_AVION.id,
    total_amount: 100,
    owed_amount: null, // 50/50 -> 50 owed to Sam
  }),
  makeTransaction({
    id: 'txn-aug-condo-sam',
    date: '2026-08-25',
    item: 'Condo Fee',
    category: 'Condo',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_CHEQUING.id,
    total_amount: 50,
    owed_amount: 50, // custom full -> 50 owed to Sam
  }),
];

/** July 2026 — a second month, so month-switching and caching are testable. */
export const JUL_2026_TRANSACTIONS: Transaction[] = [
  makeTransaction({
    id: 'txn-jul-grocery-sam',
    date: '2026-07-05',
    item: 'Costco Run',
    category: 'Grocery',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_AVION.id,
    total_amount: 180,
    owed_amount: null,
  }),
  makeTransaction({
    id: 'txn-jul-gas-rachel',
    date: '2026-07-18',
    item: 'Petro-Canada',
    category: 'Gas',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_AVION.id,
    total_amount: 70,
    owed_amount: null,
  }),
];

/** June 2026 — third month, used by the 6-month comparison chart. */
export const JUN_2026_TRANSACTIONS: Transaction[] = [
  makeTransaction({
    id: 'txn-jun-grocery-rachel',
    date: '2026-06-11',
    item: 'Costco Run',
    category: 'Grocery',
    paid_by: USER_RACHEL.id,
    account_id: ACCOUNT_RACHEL_AVION.id,
    total_amount: 210,
    owed_amount: null,
  }),
  makeTransaction({
    id: 'txn-jun-entertainment-sam',
    date: '2026-06-22',
    item: 'Cineplex',
    category: 'Entertainment',
    paid_by: USER_SAM.id,
    account_id: ACCOUNT_SAM_PASSPORT.id,
    total_amount: 45,
    owed_amount: null,
  }),
];

export const ALL_TRANSACTIONS: Transaction[] = [
  ...AUG_2026_TRANSACTIONS,
  ...JUL_2026_TRANSACTIONS,
  ...JUN_2026_TRANSACTIONS,
];

// ---------------------------------------------------------------------------
// Budgets & income
// ---------------------------------------------------------------------------

export const CATEGORY_BUDGETS: CategoryBudget[] = [
  {
    id: 'budget-grocery',
    category_id: categoryId('Grocery'),
    budget_amount: 500,
    created_at: '2021-08-01T00:00:00.000Z',
  },
  {
    id: 'budget-dinner',
    category_id: categoryId('Dinner'),
    budget_amount: 200,
    created_at: '2021-08-01T00:00:00.000Z',
  },
  {
    id: 'budget-lunch',
    category_id: categoryId('Lunch'),
    budget_amount: 50, // deliberately overspent in Aug 2026 (100 spent)
    created_at: '2021-08-01T00:00:00.000Z',
  },
];

export const INCOME_RECORDS: IncomeRecord[] = [
  {
    id: 'income-sam-aug',
    user_id: USER_SAM.id,
    pay_date: '2026-08-15',
    amount: 4200,
    source: 'Payroll',
    notes: null,
    created_at: '2026-08-15T12:00:00.000Z',
  },
  {
    id: 'income-rachel-aug',
    user_id: USER_RACHEL.id,
    pay_date: '2026-08-15',
    amount: 3800,
    source: 'Payroll',
    notes: null,
    created_at: '2026-08-15T12:00:00.000Z',
  },
];

// ---------------------------------------------------------------------------
// Whole-database seed
// ---------------------------------------------------------------------------

/**
 * The default seed for the fake Supabase: two users, 19 categories, ten
 * accounts, three months of transactions, budgets and income.
 */
export function seedDb(overrides: Partial<FakeDb> = {}): FakeDb {
  return {
    users: overrides.users ?? USERS,
    categories: overrides.categories ?? CATEGORIES,
    accounts: overrides.accounts ?? ACCOUNTS,
    transactions: overrides.transactions ?? ALL_TRANSACTIONS,
    category_budgets: overrides.category_budgets ?? CATEGORY_BUDGETS,
    income_records: overrides.income_records ?? INCOME_RECORDS,
  };
}

/** The month the app defaults to (see app-store's initial selectedDate). */
export const DEFAULT_MONTH = new Date(2026, 7, 1, 12, 0, 0);

/** A fixed "now" so anything reading the clock is deterministic. */
export const FIXED_NOW = new Date('2026-08-15T12:00:00-04:00');
