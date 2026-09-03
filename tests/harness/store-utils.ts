/**
 * Helpers for the two zustand stores.
 *
 * Both are module singletons, so without an explicit reset the data one test
 * loads is still sitting there for the next one. `resetAppStore` restores the
 * exact initial state captured at import time; `seedAppStore` is the shortcut
 * for component tests that want data on screen without driving a fetch.
 */
import { useAppStore } from '@/lib/app-store';
import { useToastStore } from '@/lib/toast-store';
import type {
  Account,
  Category,
  CategoryBudget,
  IncomeRecord,
  MerchantSuggestion,
  Transaction,
  User,
} from '@/lib/types';
import {
  ACCOUNTS,
  AUG_2026_TRANSACTIONS,
  CATEGORIES,
  CATEGORY_BUDGETS,
  DEFAULT_MONTH,
  INCOME_RECORDS,
  USERS,
} from './fixtures';

/** Captured before any test has touched the store. */
const PRISTINE_STATE = useAppStore.getState();

export interface AppStoreSeed {
  users?: User[];
  accounts?: Account[];
  categories?: Category[];
  transactions?: Transaction[];
  categoryBudgets?: CategoryBudget[];
  incomeRecords?: IncomeRecord[];
  merchantSuggestions?: MerchantSuggestion[];
  selectedDate?: Date;
  isLoading?: boolean;
  error?: string | null;
  dateBounds?: { startYear: number; startMonth: number; endYear: number; endMonth: number };
  monthlyCache?: Record<string, Transaction[]>;
  currentMonthKey?: string;
}

function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Back to a freshly-imported store: empty data, default month, no subscription. */
export function resetAppStore(overrides: AppStoreSeed = {}): void {
  try {
    useAppStore.getState().unsubscribeFromTransactions();
  } catch {
    // A half-built subscription is not worth failing a test over.
  }

  useAppStore.setState(
    {
      ...PRISTINE_STATE,
      users: [],
      accounts: [],
      categories: [],
      transactions: [],
      categoryBudgets: [],
      incomeRecords: [],
      merchantSuggestions: [],
      selectedDate: new Date(DEFAULT_MONTH),
      currentMonthKey: monthKeyOf(DEFAULT_MONTH),
      monthlyCache: {},
      dateBounds: { startYear: 2021, startMonth: 8, endYear: 2026, endMonth: 9 },
      isLoading: true,
      error: null,
      ...overrides,
    },
    true
  );

  useToastStore.getState().hideToast();
  useToastStore.setState({ message: null, type: 'info', visible: false });
}

/**
 * Puts the standard household on screen: both users, all categories and
 * accounts, and August 2026's transactions, with loading already finished.
 * Pass overrides for the one thing the test actually varies.
 */
export function seedAppStore(overrides: AppStoreSeed = {}): void {
  const selectedDate = overrides.selectedDate ?? new Date(DEFAULT_MONTH);
  const transactions = overrides.transactions ?? AUG_2026_TRANSACTIONS;
  const monthKey = overrides.currentMonthKey ?? monthKeyOf(selectedDate);

  useAppStore.setState({
    users: overrides.users ?? USERS,
    accounts: overrides.accounts ?? ACCOUNTS,
    categories: overrides.categories ?? CATEGORIES,
    transactions,
    categoryBudgets: overrides.categoryBudgets ?? CATEGORY_BUDGETS,
    incomeRecords: overrides.incomeRecords ?? INCOME_RECORDS,
    merchantSuggestions: overrides.merchantSuggestions ?? [],
    selectedDate,
    currentMonthKey: monthKey,
    monthlyCache: overrides.monthlyCache ?? { [monthKey]: transactions },
    dateBounds: overrides.dateBounds ?? {
      startYear: 2021,
      startMonth: 8,
      endYear: 2026,
      endMonth: 9,
    },
    isLoading: overrides.isLoading ?? false,
    error: overrides.error ?? null,
  });
}

/** Current store state, for assertions. */
export function appState() {
  return useAppStore.getState();
}

/** Current toast state, for assertions. */
export function toastState() {
  return useToastStore.getState();
}
