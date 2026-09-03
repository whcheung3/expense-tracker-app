import { supabase } from './supabase';
import { User, Account, Category, Transaction, CategoryBudget, IncomeRecord } from './types';

let _cachedDateBounds: { startYear: number; startMonth: number; endYear: number; endMonth: number; timestamp: number } | null = null;
let _cachedMerchantSuggestions: { item: string; category_id?: string; count: number }[] | null = null;
let _cachedMerchantSuggestionsTimestamp = 0;

/**
 * Test-only: drops the module-level caches above.
 *
 * `getDateBounds` and `getMerchantSuggestions` memoise across calls for the
 * lifetime of the module, which is exactly right in the app and exactly wrong
 * between tests — without this, whichever test ran first would decide what
 * every later test sees. Not referenced by app code.
 */
export function __resetApiCaches() {
  _cachedDateBounds = null;
  _cachedMerchantSuggestions = null;
  _cachedMerchantSuggestionsTimestamp = 0;
}

export const api = {
  async getUsers() {
    const { data, error } = await supabase.from('users').select('*').order('name');
    if (error) throw error;
    return data as User[];
  },

  async getAccounts() {
    const { data, error } = await supabase.from('accounts').select('*').order('sort_order', { ascending: true });
    if (error) throw error;
    return data as Account[];
  },

  async getCategories() {
    const { data, error } = await supabase.from('categories').select('*').order('name');
    if (error) throw error;
    return data as Category[];
  },

  async getTransactions(limit = 10000) {
    const pageSize = 1000;
    const allData: Transaction[] = [];
    let from = 0;

    while (allData.length < limit) {
      const to = from + pageSize - 1;
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;
      if (!data || data.length === 0) break;

      allData.push(...(data as Transaction[]));
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return allData;
  },

  async getTransactionsByMonth(year: number, month: number) {
    const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .gte('date', startStr)
      .lte('date', endStr)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Transaction[];
  },

  async getLatestTransactions(limit = 10) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data || []) as Transaction[];
  },

  async getTransactionById(id: string) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return (data as Transaction | null) ?? null;
  },

  async searchTransactions(query: string, limit = 10000) {
    const clean = query.trim();
    if (!clean) return [];

    const q = clean.toLowerCase();

    // 1. Find categories matching query
    const { data: catData } = await supabase.from('categories').select('id, name');
    const matchingCatIds = (catData || [])
      .filter((c: any) => c.name.toLowerCase().includes(q))
      .map((c: any) => c.id);

    // 2. Query transactions matching item name (using ilike across entire DB)
    const { data: itemData, error: itemError } = await supabase
      .from('transactions')
      .select('*')
      .ilike('item', `%${clean}%`)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (itemError) throw itemError;

    const resultMap = new Map<string, Transaction>();
    (itemData || []).forEach((t: any) => resultMap.set(t.id, t as Transaction));

    // 3. Query transactions matching category name across entire DB
    if (matchingCatIds.length > 0) {
      for (const catId of matchingCatIds) {
        const { data: catTxns } = await supabase
          .from('transactions')
          .select('*')
          .eq('category_id', catId)
          .order('date', { ascending: false })
          .limit(limit);

        (catTxns || []).forEach((t: any) => resultMap.set(t.id, t as Transaction));
      }
    }

    const list = Array.from(resultMap.values());
    list.sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime();
    });

    return list;
  },

  async getMultiMonthSummary(endYear: number, endMonth: number, count = 6) {
    const startDate = new Date(endYear, endMonth - count, 1, 12, 0, 0);
    const startStr = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(endYear, endMonth, 0).getDate();
    const endStr = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('date, total_amount, category_id, paid_by, item')
      .gte('date', startStr)
      .lte('date', endStr);

    if (error) throw error;
    return (data || []) as Pick<Transaction, 'date' | 'total_amount' | 'category_id' | 'paid_by' | 'item'>[];
  },

  async getDateBounds(force = false) {
    if (_cachedDateBounds && !force && Date.now() - _cachedDateBounds.timestamp < 300000) {
      return {
        startYear: _cachedDateBounds.startYear,
        startMonth: _cachedDateBounds.startMonth,
        endYear: _cachedDateBounds.endYear,
        endMonth: _cachedDateBounds.endMonth,
      };
    }

    try {
      const { data: latest } = await supabase
        .from('transactions')
        .select('date')
        .order('date', { ascending: false })
        .limit(1);

      const maxDateStr = latest?.[0]?.date || '2026-09-01';
      const [maxY, maxM] = maxDateStr.split('-').map(Number);

      const result = {
        startYear: 2021,
        startMonth: 8,
        endYear: maxY || 2026,
        endMonth: maxM || 9,
      };

      _cachedDateBounds = { ...result, timestamp: Date.now() };
      return result;
    } catch (e) {
      return { startYear: 2021, startMonth: 8, endYear: 2026, endMonth: 9 };
    }
  },


  async getCategoryBudgets() {
    const { data, error } = await supabase.from('category_budgets').select('*');
    if (error) throw error;
    return data as CategoryBudget[];
  },

  async getMerchantSuggestions(): Promise<{ item: string; category_id?: string; count: number }[]> {
    if (_cachedMerchantSuggestions && Date.now() - _cachedMerchantSuggestionsTimestamp < 600000) {
      return _cachedMerchantSuggestions;
    }

    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('item, category_id')
        .not('item', 'is', null)
        .order('date', { ascending: false })
        .limit(3000);

      if (error || !data) return [];

      const map = new Map<string, { originalItem: string; categoryCounts: Record<string, number>; total: number }>();

      for (const row of data) {
        const raw = (row.item || '').trim();
        if (!raw || raw.length < 2) continue;
        const key = raw.toLowerCase();

        let entry = map.get(key);
        if (!entry) {
          entry = { originalItem: raw, categoryCounts: {}, total: 0 };
          map.set(key, entry);
        }

        entry.total += 1;
        if (row.category_id) {
          entry.categoryCounts[row.category_id] = (entry.categoryCounts[row.category_id] || 0) + 1;
        }
      }

      const list: { item: string; category_id?: string; count: number }[] = [];
      map.forEach((val) => {
        let bestCat = '';
        let maxCatCount = 0;
        for (const [catId, count] of Object.entries(val.categoryCounts)) {
          if (count > maxCatCount) {
            maxCatCount = count;
            bestCat = catId;
          }
        }

        list.push({
          item: val.originalItem,
          category_id: bestCat || undefined,
          count: val.total,
        });
      });

      // Sort by frequency (most used first)
      list.sort((a, b) => b.count - a.count);

      _cachedMerchantSuggestions = list;
      _cachedMerchantSuggestionsTimestamp = Date.now();
      return list;
    } catch (e) {
      console.error('Failed to get merchant suggestions:', e);
      return [];
    }
  },

  async getIncomeRecords() {
    const { data, error } = await supabase
      .from('income_records')
      .select('*')
      .order('pay_date', { ascending: false });
    if (error) throw error;
    return data as IncomeRecord[];
  },

  async insertTransaction(transaction: Omit<Transaction, 'id' | 'created_at' | 'updated_at'>) {
    _cachedDateBounds = null;
    _cachedMerchantSuggestions = null;
    const { data, error } = await supabase
      .from('transactions')
      .insert(transaction)
      .select()
      .single();
    if (error) throw error;
    return data as Transaction;
  },

  async updateTransaction(id: string, updates: Partial<Transaction>) {
    const { data, error } = await supabase
      .from('transactions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Transaction;
  },

  async deleteTransaction(id: string) {
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  /**
   * Batch update sort_order for a list of account IDs.
   * Only sends network requests for accounts whose sort_order actually changed.
   */
  async batchUpdateAccountOrder(accountIds: string[], currentAccounts?: Account[]) {
    const updates = accountIds
      .map((id, idx) => ({ id, sort_order: idx }))
      .filter((update) => {
        if (!currentAccounts) return true;
        const existing = currentAccounts.find((a) => a.id === update.id);
        return !existing || existing.sort_order !== update.sort_order;
      });

    if (updates.length === 0) return;

    await Promise.all(
      updates.map((update) =>
        supabase
          .from('accounts')
          .update({ sort_order: update.sort_order })
          .eq('id', update.id)
      )
    );
  },

  /**
   * Set a single account as the default (sort_order=0) for a given user.
   */
  async setDefaultAccount(accountId: string, userId: string) {
    const { error: setError } = await supabase
      .from('accounts')
      .update({ sort_order: 0 })
      .eq('id', accountId);
    if (setError) throw setError;
  },

  async insertAccount(account: { user_id: string; name: string; type?: 'credit' | 'debit' | 'cash'; sort_order?: number }) {
    const { data, error } = await supabase
      .from('accounts')
      .insert({
        ...account,
        type: account.type || 'credit',
        sort_order: account.sort_order ?? 99,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Account;
  },

  async deleteAccount(id: string) {
    const { error } = await supabase
      .from('accounts')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },
};

