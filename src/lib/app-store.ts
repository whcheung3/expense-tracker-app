import { create } from 'zustand';
import { User, Account, Category, Transaction, CategoryBudget, IncomeRecord, MerchantSuggestion } from './types';
import { api } from './api';
import { supabase } from './supabase';
import { parseLocalDate, formatMonthKey } from './date-utils';

interface AppState {
  users: User[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  categoryBudgets: CategoryBudget[];
  incomeRecords: IncomeRecord[];
  merchantSuggestions: MerchantSuggestion[];
  
  // Selected Month State
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;

  // Month cache
  currentMonthKey: string;
  monthlyCache: Record<string, Transaction[]>;

  isLoading: boolean;
  error: string | null;

  // Date Bounds from Database
  dateBounds: { startYear: number; startMonth: number; endYear: number; endMonth: number };

  // Actions
  fetchInitialData: (targetYear?: number, targetMonth?: number) => Promise<void>;
  fetchMonthData: (year: number, month: number, force?: boolean) => Promise<void>;
  fetchMerchantSuggestions: () => Promise<void>;
  getMatchingSuggestions: (query: string) => MerchantSuggestion[];
  refreshAccounts: () => Promise<void>;
  refreshTransactions: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  refreshBudgets: () => Promise<void>;
  refreshSummary: () => Promise<void>;
  refreshDateBounds: () => Promise<void>;
  updateAccountOrder: (accountIds: string[]) => void;
  subscribeToTransactions: () => void;
  unsubscribeFromTransactions: () => void;
  deleteTransaction: (id: string) => Promise<void>;
  addTransaction: (txn: Transaction) => void;
  updateTransactionInStore: (id: string, updates: Partial<Transaction>) => void;
}

function getInitialDate(): { date: Date; monthKey: string; year: number; month: number } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12
  const date = new Date(year, now.getMonth(), 1, 12, 0, 0);
  const monthKey = formatMonthKey(year, month);
  return { date, monthKey, year, month };
}

export const useAppStore = create<AppState>((set, get) => {
  let transactionSubscription: any = null;
  const initial = getInitialDate();

  return {
    users: [],
    accounts: [],
    categories: [],
    transactions: [],
    categoryBudgets: [],
    incomeRecords: [],
    merchantSuggestions: [],
    selectedDate: initial.date,
    currentMonthKey: initial.monthKey,
    monthlyCache: {},
    dateBounds: { startYear: 2021, startMonth: 8, endYear: initial.year, endMonth: initial.month },
    isLoading: true,
    error: null,

    setSelectedDate: (date: Date) => {
      set({ selectedDate: date });
      get().fetchMonthData(date.getFullYear(), date.getMonth() + 1);
    },

    refreshDateBounds: async () => {
      try {
        const bounds = await api.getDateBounds(true);
        set({ dateBounds: bounds });
      } catch (e) {
        console.error('Failed to fetch date bounds:', e);
      }
    },

    fetchInitialData: async (targetYear?: number, targetMonth?: number) => {
      const selected = get().selectedDate;
      const year = targetYear ?? selected.getFullYear();
      const month = targetMonth ?? (selected.getMonth() + 1);
      const monthKey = formatMonthKey(year, month);
      const state = get();

      // If static data is already loaded, only fetch the specific month
      if (state.users.length > 0 && state.categories.length > 0) {
        await state.fetchMonthData(year, month);
        return;
      }

      set({ isLoading: true, error: null });
      try {
        const [users, accounts, categories, monthTxns, budgets, incomes] = await Promise.all([
          api.getUsers(),
          api.getAccounts(),
          api.getCategories(),
          api.getTransactionsByMonth(year, month),
          api.getCategoryBudgets(),
          api.getIncomeRecords(),
        ]);

        set((s) => ({
          users,
          accounts,
          categories,
          transactions: monthTxns,
          currentMonthKey: monthKey,
          monthlyCache: {
            ...s.monthlyCache,
            [monthKey]: monthTxns,
          },
          categoryBudgets: budgets,
          incomeRecords: incomes,
          isLoading: false,
        }));

        // Non-blocking background sync for exact database date bounds & merchant suggestions
        api.getDateBounds().then((bounds) => {
          set({ dateBounds: bounds });
        }).catch(() => {});

        get().fetchMerchantSuggestions();
      } catch (error: any) {
        console.error('Failed to fetch initial data:', error);
        set({ error: error.message || 'An error occurred', isLoading: false });
      }
    },

    fetchMerchantSuggestions: async () => {
      try {
        const suggestions = await api.getMerchantSuggestions();
        if (suggestions && suggestions.length > 0) {
          set({ merchantSuggestions: suggestions });
        }
      } catch (e) {
        console.error('Failed to load merchant suggestions:', e);
      }
    },

    getMatchingSuggestions: (query: string) => {
      const state = get();
      let rawSuggestions = state.merchantSuggestions;

      // Fallback: If merchantSuggestions is empty (e.g. cold start / offline), extract from loaded transactions
      if (rawSuggestions.length === 0 && state.transactions.length > 0) {
        const counts: Record<string, { item: string; count: number; category_id?: string }> = {};
        for (const txn of state.transactions) {
          const name = (txn.item || '').trim();
          if (name.length < 2) continue;
          const key = name.toLowerCase();
          if (!counts[key]) {
            counts[key] = { item: name, count: 1, category_id: txn.category_id };
          } else {
            counts[key].count++;
          }
        }
        rawSuggestions = Object.values(counts).sort((a, b) => b.count - a.count);
      }

      const q = (query || '').trim().toLowerCase();

      // If empty query, return top 8 most frequent merchants
      if (!q) {
        return rawSuggestions.slice(0, 8);
      }

      // Filter and rank: items starting with query first, then items containing query
      const startsWith: MerchantSuggestion[] = [];
      const includes: MerchantSuggestion[] = [];

      for (const item of rawSuggestions) {
        const nameLower = item.item.toLowerCase();
        if (nameLower.startsWith(q)) {
          startsWith.push(item);
        } else if (nameLower.includes(q)) {
          includes.push(item);
        }
      }

      // Sort both buckets by usage count descending
      startsWith.sort((a, b) => b.count - a.count);
      includes.sort((a, b) => b.count - a.count);

      return [...startsWith, ...includes].slice(0, 8);
    },

    fetchMonthData: async (year: number, month: number, force = false) => {
      const monthKey = formatMonthKey(year, month);
      const cached = get().monthlyCache[monthKey];

      if (cached && !force) {
        // Immediate 0ms cache hit — page renders instantly!
        set({ transactions: cached, currentMonthKey: monthKey });

        // Non-blocking background sync so every tab switch calls API and keeps data 100% fresh
        api.getTransactionsByMonth(year, month).then((freshTxns) => {
          set((state) => ({
            transactions: state.currentMonthKey === monthKey ? freshTxns : state.transactions,
            monthlyCache: {
              ...state.monthlyCache,
              [monthKey]: freshTxns,
            },
          }));
        }).catch(() => {});
        return;
      }

      set({ isLoading: true, currentMonthKey: monthKey });
      try {
        const monthTxns = await api.getTransactionsByMonth(year, month);
        set((state) => ({
          transactions: monthTxns,
          currentMonthKey: monthKey,
          monthlyCache: {
            ...state.monthlyCache,
            [monthKey]: monthTxns,
          },
          isLoading: false,
        }));
      } catch (err: any) {
        console.error(`Failed to fetch data for ${monthKey}:`, err);
        set({ isLoading: false, error: err.message });
      }
    },

    updateAccountOrder: (accountIds: string[]) => {
      set((state) => {
        const orderMap = new Map(accountIds.map((id, idx) => [id, idx]));
        const updated = state.accounts.map((acc) => {
          if (orderMap.has(acc.id)) {
            return { ...acc, sort_order: orderMap.get(acc.id)! };
          }
          return acc;
        });
        return { accounts: updated };
      });
    },

    refreshAccounts: async () => {
      try {
        const accounts = await api.getAccounts();
        set({ accounts });
      } catch (err) {
        console.error('Failed to refresh accounts:', err);
      }
    },

    refreshTransactions: async () => {
      try {
        const [yStr, mStr] = get().currentMonthKey.split('-');
        await get().fetchMonthData(parseInt(yStr, 10), parseInt(mStr, 10), true);
      } catch (err) {
        console.error('Failed to refresh transactions:', err);
      }
    },

    refreshCategories: async () => {
      try {
        const categories = await api.getCategories();
        set({ categories });
      } catch (err) {
        console.error('Failed to refresh categories:', err);
      }
    },

    refreshBudgets: async () => {
      try {
        const categoryBudgets = await api.getCategoryBudgets();
        set({ categoryBudgets });
      } catch (err) {
        console.error('Failed to refresh budgets:', err);
      }
    },

    refreshSummary: async () => {
      try {
        const [accounts, categoryBudgets] = await Promise.all([
          api.getAccounts(),
          api.getCategoryBudgets(),
        ]);
        set({ accounts, categoryBudgets });
      } catch (err) {
        console.error('Failed to refresh summary:', err);
      }
    },

    subscribeToTransactions: () => {
      if (transactionSubscription) return;

      transactionSubscription = supabase
        .channel('public:transactions')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'transactions' },
          () => {
            // Silently refresh current month data when changes happen
            const [yStr, mStr] = get().currentMonthKey.split('-');
            get().fetchMonthData(parseInt(yStr, 10), parseInt(mStr, 10), true);
          }
        )
        .subscribe();
    },

    unsubscribeFromTransactions: () => {
      if (transactionSubscription) {
        supabase.removeChannel(transactionSubscription);
        transactionSubscription = null;
      }
    },

    deleteTransaction: async (id: string) => {
      await api.deleteTransaction(id);
      const currentMonthKey = get().currentMonthKey;
      set((state) => ({
        transactions: state.transactions.filter(t => t.id !== id),
        monthlyCache: {
          ...state.monthlyCache,
          [currentMonthKey]: (state.monthlyCache[currentMonthKey] || []).filter(t => t.id !== id)
        }
      }));
    },

    addTransaction: (txn: Transaction) => {
      const txnDate = parseLocalDate(txn.date);
      const txnYear = txnDate.getFullYear();
      const txnMonth = txnDate.getMonth() + 1;
      const txnMonthKey = formatMonthKey(txnYear, txnMonth);
      const rawItem = (txn.item || '').trim();
      
      set((state) => {
        let updatedSuggestions = [...state.merchantSuggestions];
        if (rawItem && rawItem.length >= 2) {
          const itemKey = rawItem.toLowerCase();
          const existingIdx = updatedSuggestions.findIndex(s => s.item.toLowerCase() === itemKey);
          if (existingIdx >= 0) {
            updatedSuggestions[existingIdx] = {
              ...updatedSuggestions[existingIdx],
              count: updatedSuggestions[existingIdx].count + 1,
              category_id: txn.category_id || updatedSuggestions[existingIdx].category_id,
            };
          } else {
            updatedSuggestions.unshift({
              item: rawItem,
              category_id: txn.category_id,
              count: 1,
            });
          }
          updatedSuggestions.sort((a, b) => b.count - a.count);
        }

        const existingTargetList = state.monthlyCache[txnMonthKey] || (state.currentMonthKey === txnMonthKey ? state.transactions : []);
        const updatedTargetList = [txn, ...existingTargetList.filter(t => t.id !== txn.id)];

        const newMonthlyCache = {
          ...state.monthlyCache,
          [txnMonthKey]: updatedTargetList,
        };

        const updatedDateBounds = { ...state.dateBounds };
        if (txnYear > updatedDateBounds.endYear || (txnYear === updatedDateBounds.endYear && txnMonth > updatedDateBounds.endMonth)) {
          updatedDateBounds.endYear = txnYear;
          updatedDateBounds.endMonth = txnMonth;
        }

        const newSelectedDate = new Date(txnYear, txnDate.getMonth(), 1, 12, 0, 0);

        return {
          selectedDate: newSelectedDate,
          currentMonthKey: txnMonthKey,
          transactions: updatedTargetList,
          merchantSuggestions: updatedSuggestions,
          monthlyCache: newMonthlyCache,
          dateBounds: updatedDateBounds,
        };
      });
    },

    updateTransactionInStore: (id: string, updates: Partial<Transaction>) => {
      set((state) => {
        const existingTxn = state.transactions.find((t) => t.id === id);
        const updatedTxn = existingTxn ? { ...existingTxn, ...updates } : null;

        const updateList = (list: Transaction[]) =>
          list.map((t) => (t.id === id ? { ...t, ...updates } : t));

        if (!updatedTxn || !updates.date) {
          const currentMonthKey = state.currentMonthKey;
          return {
            transactions: updateList(state.transactions),
            monthlyCache: {
              ...state.monthlyCache,
              [currentMonthKey]: updateList(state.monthlyCache[currentMonthKey] || []),
            },
          };
        }

        const newDate = parseLocalDate(updates.date);
        const newYear = newDate.getFullYear();
        const newMonth = newDate.getMonth() + 1;
        const newMonthKey = formatMonthKey(newYear, newMonth);

        if (newMonthKey === state.currentMonthKey) {
          return {
            transactions: updateList(state.transactions),
            monthlyCache: {
              ...state.monthlyCache,
              [newMonthKey]: updateList(state.monthlyCache[newMonthKey] || []),
            },
          };
        }

        // Transaction moved to a different month
        const oldMonthKey = state.currentMonthKey;
        const cleanedOldList = (state.monthlyCache[oldMonthKey] || state.transactions).filter((t) => t.id !== id);
        const newMonthExisting = (state.monthlyCache[newMonthKey] || []).filter((t) => t.id !== id);
        const updatedNewList = [updatedTxn, ...newMonthExisting].sort((a, b) => {
          const dDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (dDiff !== 0) return dDiff;
          return (b.created_at || '').localeCompare(a.created_at || '');
        });

        return {
          selectedDate: new Date(newYear, newDate.getMonth(), 1, 12, 0, 0),
          currentMonthKey: newMonthKey,
          transactions: updatedNewList,
          monthlyCache: {
            ...state.monthlyCache,
            [oldMonthKey]: cleanedOldList,
            [newMonthKey]: updatedNewList,
          },
        };
      });
    }
  };
});
