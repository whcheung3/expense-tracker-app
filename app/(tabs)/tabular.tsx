import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { View, Text, ScrollView, TextInput, Platform, ActivityIndicator } from 'react-native';
import { AppPressable } from '@/components/AppPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/lib/app-store';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { Header } from '@/components/Header';
import { MonthSelectorBar } from '@/components/MonthSelectorBar';
import { DeleteConfirmationModal } from '@/components/DeleteConfirmationModal';
import { CalendarPopover } from '@/components/CalendarPopover';
import { SmartItemInput } from '@/components/SmartItemInput';
import { formatMoney } from '@/lib/format';
import { toast } from '@/lib/toast-store';
import { useFocusEffect } from 'expo-router';
import { ExportExcelModal } from '@/components/ExportExcelModal';
import { Account, Category, Transaction, User } from '@/lib/types';
import { formatMonthKey } from '@/lib/date-utils';
import { scrollToTop } from '@/lib/scroll-utils';

export type SortColumn = 'date' | 'item' | 'category' | 'paid_by' | 'account' | 'total_amount' | 'split' | 'owed_amount' | null;
export type SortDirection = 'asc' | 'desc' | null;

export interface ColumnFilters {
  item: string;
  categories: string[];
  paidBy: string[];
  accounts: string[];
  splitTypes: string[]; // 'even' | 'none' | 'custom'
}

export type SplitType = 'even' | 'none' | 'custom';

/**
 * The split shape a row shows, read back out of the amounts rather than stored.
 *
 * Picking "Custom" in the dropdown deliberately leaves the amounts untouched
 * until the user types a new owed value, so an explicit override list is the
 * only way a row that currently happens to sit at exactly half the total can
 * stay on "Custom" instead of snapping back to "50/50 Even".
 */
export function deriveSplitType(
  row: Pick<Transaction, 'owed_amount' | 'total_amount'>,
  isExplicitCustom: boolean
): SplitType {
  const is5050 = Math.abs(Number(row.owed_amount) - Number(row.total_amount) / 2) < 0.01;
  const isMineOnly = Number(row.owed_amount) === 0;
  const isCustom = isExplicitCustom || (!is5050 && !isMineOnly);
  return isMineOnly ? 'none' : isCustom ? 'custom' : 'even';
}

export interface ProcessTransactionsInput {
  transactions: Transaction[];
  localRows: Record<string, Partial<Transaction>>;
  categories: Category[];
  users: User[];
  accounts: Account[];
  globalSearch: string;
  filters: ColumnFilters;
  sortCol: SortColumn;
  sortDir: SortDirection;
  pinnedNewRowIds: string[];
  customSplitRowIds: string[];
}

/**
 * Filter -> sort -> pin, in that order.
 *
 * Every step reads `{ ...txn, ...localRows[txn.id] }` rather than the server
 * row, so a cell the user has typed into but not yet committed still filters
 * and sorts by what is on screen. Pinning is applied last and outside the sort
 * so a just-inserted row cannot be pushed out of sight by the active sort.
 */
export function processTransactions({
  transactions,
  localRows,
  categories,
  users,
  accounts,
  globalSearch,
  filters,
  sortCol,
  sortDir,
  pinnedNewRowIds,
  customSplitRowIds,
}: ProcessTransactionsInput): Transaction[] {
  // 1. Filter
  let list = transactions.filter((txn) => {
    const currentRow = { ...txn, ...(localRows[txn.id] || {}) };
    const cat = categories.find((c) => c.id === currentRow.category_id);
    const catName = cat?.name || '';
    const itemName = currentRow.item || '';

    // Global search
    if (globalSearch) {
      const q = globalSearch.toLowerCase();
      if (!itemName.toLowerCase().includes(q) && !catName.toLowerCase().includes(q)) {
        return false;
      }
    }

    // Column filter: Item
    if (filters.item && !itemName.toLowerCase().includes(filters.item.toLowerCase())) {
      return false;
    }

    // Column filter: Categories
    if (filters.categories.length > 0 && !filters.categories.includes(currentRow.category_id)) {
      return false;
    }

    // Column filter: Paid By
    if (filters.paidBy.length > 0 && !filters.paidBy.includes(currentRow.paid_by)) {
      return false;
    }

    // Column filter: Account
    if (filters.accounts.length > 0 && !filters.accounts.includes(currentRow.account_id)) {
      return false;
    }

    // Column filter: Split Type
    if (filters.splitTypes.length > 0) {
      const split = deriveSplitType(currentRow, customSplitRowIds.includes(txn.id));
      if (!filters.splitTypes.includes(split)) return false;
    }

    return true;
  });

  // 2. Sort
  if (sortCol && sortDir) {
    list = [...list].sort((a, b) => {
      const rowA = { ...a, ...(localRows[a.id] || {}) };
      const rowB = { ...b, ...(localRows[b.id] || {}) };
      let valA: any = '';
      let valB: any = '';

      if (sortCol === 'date') {
        valA = rowA.date;
        valB = rowB.date;
      } else if (sortCol === 'item') {
        valA = (rowA.item || '').toLowerCase();
        valB = (rowB.item || '').toLowerCase();
      } else if (sortCol === 'category') {
        valA = (categories.find((c) => c.id === rowA.category_id)?.name || '').toLowerCase();
        valB = (categories.find((c) => c.id === rowB.category_id)?.name || '').toLowerCase();
      } else if (sortCol === 'paid_by') {
        valA = (users.find((u) => u.id === rowA.paid_by)?.name || '').toLowerCase();
        valB = (users.find((u) => u.id === rowB.paid_by)?.name || '').toLowerCase();
      } else if (sortCol === 'account') {
        valA = (accounts.find((acc) => acc.id === rowA.account_id)?.name || '').toLowerCase();
        valB = (accounts.find((acc) => acc.id === rowB.account_id)?.name || '').toLowerCase();
      } else if (sortCol === 'total_amount') {
        valA = Number(rowA.total_amount || 0);
        valB = Number(rowB.total_amount || 0);
      } else if (sortCol === 'owed_amount') {
        valA = Number(rowA.owed_amount || 0);
        valB = Number(rowB.owed_amount || 0);
      }

      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }

  // 3. Separate pinned new rows so they ALWAYS stay at the very top
  const pinnedRows: Transaction[] = [];
  const regularRows: Transaction[] = [];

  list.forEach((t) => {
    if (pinnedNewRowIds.includes(t.id)) {
      pinnedRows.push(t);
    } else {
      regularRows.push(t);
    }
  });

  return [...pinnedRows, ...regularRows];
}

export default function TabularScreen() {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const {
    users,
    transactions,
    accounts,
    categories,
    selectedDate,
    setSelectedDate,
    monthlyCache,
    isLoading,
    fetchInitialData,
    fetchMonthData,
    deleteTransaction,
    addTransaction,
  } = useAppStore();

  const [globalSearch, setGlobalSearch] = useState('');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [localRows, setLocalRows] = useState<Record<string, Partial<Transaction>>>({});
  const [isSavingRow, setIsSavingRow] = useState<string | null>(null);
  
  // Track newly created rows to keep them pinned at the top
  const [pinnedNewRowIds, setPinnedNewRowIds] = useState<string[]>([]);

  // Explicit tracking for rows set to custom split
  const [customSplitRowIds, setCustomSplitRowIds] = useState<string[]>([]);

  // Date picker popover state for individual row
  const [activeDatePickerTxnId, setActiveDatePickerTxnId] = useState<string | null>(null);

  // Delete modal state
  const [deletingTxn, setDeletingTxn] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Export Excel modal state
  const [showExportModal, setShowExportModal] = useState(false);

  // Excel-style Column Sort
  const [sortCol, setSortCol] = useState<SortColumn>(null);
  const [sortDir, setSortDir] = useState<SortDirection>(null);

  // Excel-style Column Filters
  const [filters, setFilters] = useState<ColumnFilters>({
    item: '',
    categories: [],
    paidBy: [],
    accounts: [],
    splitTypes: [],
  });

  // Active filter popover dropdown: 'category' | 'paidBy' | 'account' | 'split' | null
  const [activeFilterMenu, setActiveFilterMenu] = useState<string | null>(null);

  // Click-outside listener for filter popovers that NEVER intercepts checkbox clicks
  useEffect(() => {
    if (!activeFilterMenu) return;
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('.filter-popover-container') && !target.closest('.filter-trigger-btn')) {
        setActiveFilterMenu(null);
      }
    };

    document.addEventListener('mousedown', handleDocumentClick);
    return () => document.removeEventListener('mousedown', handleDocumentClick);
  }, [activeFilterMenu]);

  // Initial fetch on mount
  useEffect(() => {
    fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
  }, []);

  // Scroll to top on focus & sync month data
  useFocusEffect(
    useCallback(() => {
      const key = formatMonthKey(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      if (!monthlyCache[key]) {
        fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      }
      scrollToTop(scrollViewRef);
    }, [selectedDate, fetchMonthData, monthlyCache])
  );

  const handleSelectMonth = (date: Date) => {
    setSelectedDate(date);
    setPinnedNewRowIds([]); // Reset pinned state when switching month
    setActiveFilterMenu(null);
    setActiveDatePickerTxnId(null);
  };

  // Toggle Column Sort (asc -> desc -> null)
  const handleToggleSort = (col: SortColumn) => {
    if (sortCol !== col) {
      setSortCol(col);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
      setSortDir(null);
    }
  };

  // Filter & Sort Transactions
  const processedTransactions = useMemo(
    () =>
      processTransactions({
        transactions,
        localRows,
        categories,
        users,
        accounts,
        globalSearch,
        filters,
        sortCol,
        sortDir,
        pinnedNewRowIds,
        customSplitRowIds,
      }),
    [transactions, localRows, categories, users, accounts, globalSearch, filters, sortCol, sortDir, pinnedNewRowIds, customSplitRowIds]
  );

  // Total amount of currently visible rows
  const visibleTotal = useMemo(() => {
    return processedTransactions.reduce((sum, t) => sum + Number(t.total_amount || 0), 0);
  }, [processedTransactions]);

  const hasActiveFilters = useMemo(() => {
    return (
      Boolean(globalSearch) ||
      Boolean(filters.item) ||
      filters.categories.length > 0 ||
      filters.paidBy.length > 0 ||
      filters.accounts.length > 0 ||
      filters.splitTypes.length > 0 ||
      sortCol !== null
    );
  }, [globalSearch, filters, sortCol]);

  const handleClearAllFilters = () => {
    setGlobalSearch('');
    setSortCol(null);
    setSortDir(null);
    setFilters({
      item: '',
      categories: [],
      paidBy: [],
      accounts: [],
      splitTypes: [],
    });
    setActiveFilterMenu(null);
  };

  // Insert a new blank row at top of sheet with today or latest month date
  const handleAddNewRow = async () => {
    const defaultUser = users.find((u) => u.name.toLowerCase().includes('rachel')) || users[0];
    const defaultCat = categories.find((c) => c.name.toLowerCase() === 'grocery') || categories[0];
    const userAccounts = accounts.filter((a) => a.user_id === defaultUser?.id);
    const defaultAccount = userAccounts[0] || accounts[0];

    const now = new Date();
    let initialDateStr = format(selectedDate, 'yyyy-MM-dd');
    if (now.getFullYear() === selectedDate.getFullYear() && now.getMonth() === selectedDate.getMonth()) {
      initialDateStr = format(now, 'yyyy-MM-dd');
    } else if (transactions.length > 0) {
      initialDateStr = transactions[0].date;
    }

    try {
      const newTxn = await api.insertTransaction({
        date: initialDateStr,
        item: '',
        total_amount: 0,
        owed_amount: 0,
        category_id: defaultCat?.id || '',
        paid_by: defaultUser?.id || '',
        account_id: defaultAccount?.id || '',
        notes: '50/50 Split',
      });

      // 1. Optimistically insert into Zustand store immediately
      addTransaction(newTxn);

      // 2. Pin this new row to the top
      setPinnedNewRowIds((prev) => [newTxn.id, ...prev]);
      setEditingRowId(newTxn.id);
      toast.success('New row inserted at top!');

      // 3. Silently re-sync with DB
      fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1, true).catch(() => {});
    } catch (e: any) {
      toast.error('Failed to create row');
    }
  };

  // Update a field in local state for typing inputs
  const handleCellChange = (id: string, field: keyof Transaction, value: any) => {
    setLocalRows((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {}),
        [field]: value,
      },
    }));
  };

  // Instant save for dropdowns, date picker, and split selector
  const handleInstantSave = async (id: string, partialChanges: Partial<Transaction>) => {
    setLocalRows((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {}),
        ...partialChanges,
      },
    }));

    setIsSavingRow(id);
    try {
      await api.updateTransaction(id, partialChanges);
      await fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1, true);
      toast.success('Updated');
    } catch (e) {
      toast.error('Failed to update');
    } finally {
      setIsSavingRow(null);
    }
  };

  // Commit text field edits to DB
  const handleSaveRow = async (txn: Transaction) => {
    const changes = localRows[txn.id];
    if (!changes || Object.keys(changes).length === 0) {
      setEditingRowId(null);
      return;
    }

    setIsSavingRow(txn.id);
    try {
      let finalOwed = changes.owed_amount !== undefined ? changes.owed_amount : txn.owed_amount;
      const total = Number(changes.total_amount !== undefined ? changes.total_amount : txn.total_amount);

      if (changes.total_amount !== undefined && changes.owed_amount === undefined) {
        if (txn.owed_amount === txn.total_amount / 2) {
          finalOwed = total / 2;
        } else if (txn.owed_amount === 0) {
          finalOwed = 0;
        }
      }

      await api.updateTransaction(txn.id, {
        ...changes,
        ...(finalOwed !== undefined ? { owed_amount: finalOwed } : {}),
      });

      setLocalRows((prev) => {
        const next = { ...prev };
        delete next[txn.id];
        return next;
      });

      await fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1, true);
      toast.success('Saved!');
    } catch (e) {
      toast.error('Failed to save changes');
    } finally {
      setIsSavingRow(null);
      setEditingRowId(null);
    }
  };

  // Trigger Delete confirmation modal
  const handleDeleteClick = (txn: Transaction) => {
    setDeletingTxn(txn);
  };

  // Confirm delete from modal
  const handleConfirmDelete = async () => {
    if (!deletingTxn) return;
    setIsDeleting(true);
    try {
      await deleteTransaction(deletingTxn.id);
      setPinnedNewRowIds((prev) => prev.filter((item) => item !== deletingTxn.id));
      toast.info('Row deleted');
    } catch (e) {
      toast.error('Failed to delete row');
    } finally {
      setIsDeleting(false);
      setDeletingTxn(null);
    }
  };

  return (
    <View className="flex-1 bg-[#FAF8F5]" style={{ paddingTop: insets.top }}>
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        contentContainerClassName="px-4 sm:px-6 md:px-10 lg:px-12 py-3 sm:py-6 pb-32 w-full items-center"
        contentContainerStyle={{ paddingBottom: Math.max(120, insets.bottom + 80) }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-[1440px] mx-auto">
          {/* Top Header with Pinned Action Buttons */}
          <Header
            title="Tabular"
            subtitle="Spreadsheet expense ledger"
            showActions={false}
            actionButton={
              <View className="flex-row items-center gap-1.5 sm:gap-2">
                {hasActiveFilters && (
                  <AppPressable
                    testID="clear-all-filters"
                    onPress={handleClearAllFilters}
                    haptic="selection"
                    className="px-2.5 sm:px-3 py-1.5 sm:py-2 bg-stone-100 hover:bg-stone-200 rounded-full flex-row items-center gap-1 transition-all cursor-pointer"
                  >
                    <Ionicons name="close-circle-outline" size={13} color="#475569" />
                    <Text className="text-xs font-bold text-slate-700">Clear</Text>
                  </AppPressable>
                )}

                <AppPressable
                  testID="export-excel-btn"
                  onPress={() => setShowExportModal(true)}
                  haptic="selection"
                  className="px-3 sm:px-3.5 py-2 bg-stone-100 hover:bg-stone-200 active:bg-stone-300 rounded-full flex-row items-center gap-1.5 transition-all cursor-pointer shrink-0 border border-stone-200/80"
                >
                  <Ionicons name="download-outline" size={15} color="#334155" />
                  <Text className="text-xs font-bold text-slate-700 whitespace-nowrap">Export</Text>
                </AppPressable>

                <AppPressable
                  testID="insert-row"
                  onPress={handleAddNewRow}
                  haptic="medium"
                  className="px-3.5 sm:px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-full flex-row items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text className="text-xs font-bold text-white whitespace-nowrap">Insert Row</Text>
                </AppPressable>
              </View>
            }
          />

          {/* Month Selector Bar with Drag-to-Scroll & Dynamic DB-driven Date Range */}
          <MonthSelectorBar
            selectedDate={selectedDate}
            onSelectMonth={handleSelectMonth}
          />

          {/* Table Toolbar (Search & Real-time Stats) */}
          <View className="bg-white rounded-2xl p-3 md:p-4 border border-stone-200/80 shadow-2xs mb-4 flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            {/* Global Search Input */}
            <View className="flex-1 flex-row items-center bg-stone-50 rounded-xl px-3 py-2 border border-stone-200/70 w-full sm:max-w-[320px]">
              <Ionicons name="search-outline" size={15} color="#94A3B8" />
              <TextInput
                testID="global-search"
                placeholder="Search description, merchant..."
                value={globalSearch}
                onChangeText={setGlobalSearch}
                placeholderTextColor="#94A3B8"
                className="flex-1 text-xs text-slate-900 ml-2 py-0 font-medium"
                style={{ outlineStyle: 'none' } as any}
              />
              {globalSearch !== '' && (
                <AppPressable
                  testID="clear-global-search"
                  onPress={() => setGlobalSearch('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  haptic="selection"
                >
                  <Ionicons name="close-circle" size={14} color="#94A3B8" />
                </AppPressable>
              )}
            </View>

            {/* Real-time Counters */}
            <View className="flex-row items-center justify-end w-full sm:w-auto gap-4">
              <View className="flex-row items-center gap-3 ml-auto">
                <View className="items-end">
                  <Text className="text-[10px] font-bold text-slate-400 uppercase">Rows</Text>
                  <Text testID="visible-row-count" className="text-xs font-bold text-slate-800">{processedTransactions.length}</Text>
                </View>
                <View className="h-6 w-px bg-stone-200" />
                <View className="items-end">
                  <Text className="text-[10px] font-bold text-slate-400 uppercase">Total</Text>
                  <Text testID="visible-total" className="text-xs font-black text-slate-900">${formatMoney(visibleTotal, 2)}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Interactive Spreadsheet Table - Clean Responsive Grid with Restored # Column */}
          {Platform.OS === 'web' ? (
            <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs overflow-hidden pb-16">
              <div
                className="overflow-x-auto w-full min-h-[360px]"
                style={{ WebkitOverflowScrolling: 'touch' } as any}
              >
                <table className="w-full text-left border-collapse min-w-[1040px]">
                  {/* Excel-Style Table Header with Sort & Filters */}
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider select-none">
                      {/* Index Column */}
                      <th className="py-3.5 px-3 w-12 text-center text-slate-400">
                        #
                      </th>

                      {/* Date Column Header */}
                      <th className="py-3.5 px-3 w-36 relative">
                        <div className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-date" onClick={() => handleToggleSort('date')}>
                          <span>Date</span>
                          <Ionicons
                            name={sortCol === 'date' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                            size={12}
                            color={sortCol === 'date' ? '#0F172A' : '#94A3B8'}
                          />
                        </div>
                      </th>

                      {/* Item / Description Column Header */}
                      <th className="py-3.5 px-3 min-w-[220px] relative">
                        <div className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-item" onClick={() => handleToggleSort('item')}>
                          <span>Item / Description</span>
                          <Ionicons
                            name={sortCol === 'item' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                            size={12}
                            color={sortCol === 'item' ? '#0F172A' : '#94A3B8'}
                          />
                        </div>
                      </th>

                      {/* Category Column Header (with Filter Dropdown) */}
                      <th className="py-3.5 px-3 w-44 relative">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-category" onClick={() => handleToggleSort('category')}>
                            <span>Category</span>
                            <Ionicons
                              name={sortCol === 'category' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                              size={12}
                              color={sortCol === 'category' ? '#0F172A' : '#94A3B8'}
                            />
                          </div>

                          <button
                            data-testid="filter-trigger-category"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFilterMenu(activeFilterMenu === 'category' ? null : 'category');
                            }}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${filters.categories.length > 0 ? 'bg-indigo-100 text-indigo-700 font-bold' : 'hover:bg-stone-200/70 text-slate-400'
                              }`}
                            title="Filter Categories"
                          >
                            <Ionicons name="funnel" size={11} />
                          </button>
                        </div>

                        {/* Category Filter Dropdown */}
                        {activeFilterMenu === 'category' && (
                          <div
                            data-testid="filter-popover-category"
                            className="filter-popover-container absolute left-0 top-full mt-1.5 bg-white rounded-2xl shadow-xl border border-stone-200 p-3 z-50 min-w-[200px] max-h-72 overflow-y-auto"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-stone-100 text-[10px] font-bold text-slate-400 uppercase">
                              <span>Filter Categories</span>
                              {filters.categories.length > 0 && (
                                <button onClick={() => setFilters((f) => ({ ...f, categories: [] }))} className="text-indigo-600 hover:underline">
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="mt-2 gap-1.5 flex flex-col">
                              {categories.map((c) => {
                                const checked = filters.categories.includes(c.id);
                                return (
                                  <label key={c.id} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-stone-50 p-1 rounded-md">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setFilters((f) => ({ ...f, categories: [...f.categories, c.id] }));
                                        } else {
                                          setFilters((f) => ({ ...f, categories: f.categories.filter((id) => id !== c.id) }));
                                        }
                                      }}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{c.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </th>

                      {/* Paid By Column Header (with Filter Dropdown) */}
                      <th className="py-3.5 px-3 w-32 relative">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-paid_by" onClick={() => handleToggleSort('paid_by')}>
                            <span>Paid By</span>
                            <Ionicons
                              name={sortCol === 'paid_by' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                              size={12}
                              color={sortCol === 'paid_by' ? '#0F172A' : '#94A3B8'}
                            />
                          </div>

                          <button
                            data-testid="filter-trigger-paidBy"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFilterMenu(activeFilterMenu === 'paidBy' ? null : 'paidBy');
                            }}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${filters.paidBy.length > 0 ? 'bg-indigo-100 text-indigo-700 font-bold' : 'hover:bg-stone-200/70 text-slate-400'
                              }`}
                            title="Filter Paid By"
                          >
                            <Ionicons name="funnel" size={11} />
                          </button>
                        </div>

                        {/* Paid By Filter Dropdown */}
                        {activeFilterMenu === 'paidBy' && (
                          <div
                            data-testid="filter-popover-paidBy"
                            className="filter-popover-container absolute left-0 top-full mt-1.5 bg-white rounded-2xl shadow-xl border border-stone-200 p-3 z-50 min-w-[180px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-stone-100 text-[10px] font-bold text-slate-400 uppercase">
                              <span>Filter Member</span>
                              {filters.paidBy.length > 0 && (
                                <button onClick={() => setFilters((f) => ({ ...f, paidBy: [] }))} className="text-indigo-600 hover:underline">
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="mt-2 gap-1.5 flex flex-col">
                              {users.map((u) => {
                                const checked = filters.paidBy.includes(u.id);
                                return (
                                  <label key={u.id} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-stone-50 p-1 rounded-md">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setFilters((f) => ({ ...f, paidBy: [...f.paidBy, u.id] }));
                                        } else {
                                          setFilters((f) => ({ ...f, paidBy: f.paidBy.filter((id) => id !== u.id) }));
                                        }
                                      }}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{u.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </th>

                      {/* Account Column Header */}
                      <th className="py-3.5 px-3 w-40 relative">
                        <div className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-account" onClick={() => handleToggleSort('account')}>
                          <span>Account</span>
                          <Ionicons
                            name={sortCol === 'account' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                            size={12}
                            color={sortCol === 'account' ? '#0F172A' : '#94A3B8'}
                          />
                        </div>
                      </th>

                      {/* Total Amount ($) Column Header */}
                      <th className="py-3.5 px-3 w-32 text-right relative">
                        <div className="flex items-center justify-end gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-total_amount" onClick={() => handleToggleSort('total_amount')}>
                          <span>Total ($)</span>
                          <Ionicons
                            name={sortCol === 'total_amount' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                            size={12}
                            color={sortCol === 'total_amount' ? '#0F172A' : '#94A3B8'}
                          />
                        </div>
                      </th>

                      {/* Split Type Column Header (with Filter Dropdown) */}
                      <th className="py-3.5 px-3 w-32 relative">
                        <div className="flex items-center justify-between">
                          <span>Split</span>
                          <button
                            data-testid="filter-trigger-split"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFilterMenu(activeFilterMenu === 'split' ? null : 'split');
                            }}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${filters.splitTypes.length > 0 ? 'bg-indigo-100 text-indigo-700 font-bold' : 'hover:bg-stone-200/70 text-slate-400'
                              }`}
                            title="Filter Split Type"
                          >
                            <Ionicons name="funnel" size={11} />
                          </button>
                        </div>

                        {/* Split Filter Dropdown */}
                        {activeFilterMenu === 'split' && (
                          <div
                            data-testid="filter-popover-split"
                            className="filter-popover-container absolute left-0 top-full mt-1.5 bg-white rounded-2xl shadow-xl border border-stone-200 p-3 z-50 min-w-[160px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-stone-100 text-[10px] font-bold text-slate-400 uppercase">
                              <span>Filter Split</span>
                              {filters.splitTypes.length > 0 && (
                                <button onClick={() => setFilters((f) => ({ ...f, splitTypes: [] }))} className="text-indigo-600 hover:underline">
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="mt-2 gap-1.5 flex flex-col">
                              {[
                                { id: 'even', label: '50/50 Even' },
                                { id: 'none', label: 'Mine Only' },
                                { id: 'custom', label: 'Custom' },
                              ].map((s) => {
                                const checked = filters.splitTypes.includes(s.id);
                                return (
                                  <label key={s.id} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-stone-50 p-1 rounded-md">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setFilters((f) => ({ ...f, splitTypes: [...f.splitTypes, s.id] }));
                                        } else {
                                          setFilters((f) => ({ ...f, splitTypes: f.splitTypes.filter((id: string) => id !== s.id) }));
                                        }
                                      }}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{s.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </th>

                      {/* Owed Amount ($) Column Header */}
                      <th className="py-3.5 px-3 w-32 text-right relative">
                        <div className="flex items-center justify-end gap-1.5 cursor-pointer hover:text-slate-900 transition-colors" data-testid="sort-owed_amount" onClick={() => handleToggleSort('owed_amount')}>
                          <span>Owed ($)</span>
                          <Ionicons
                            name={sortCol === 'owed_amount' ? (sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical-outline'}
                            size={12}
                            color={sortCol === 'owed_amount' ? '#0F172A' : '#94A3B8'}
                          />
                        </div>
                      </th>

                      {/* Actions Header */}
                      <th className="py-3.5 px-3 w-16 text-center">
                        <span>Act</span>
                      </th>
                    </tr>
                  </thead>

                  {/* Table Body Rows */}
                  <tbody className="divide-y divide-stone-100 text-xs text-slate-800 font-medium">
                    {processedTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-16 text-center text-slate-400">
                          <View className="items-center justify-center gap-2">
                            <Ionicons name="document-text-outline" size={36} color="#CBD5E1" />
                            <Text className="text-sm font-bold text-slate-500">No transactions match the criteria.</Text>
                            <Text className="text-xs text-slate-400">Click "+ Insert Row" above to create an entry</Text>
                          </View>
                        </td>
                      </tr>
                    ) : (
                      processedTransactions.map((txn, index) => {
                        const isSaving = isSavingRow === txn.id;
                        const isEditing = editingRowId === txn.id;
                        const isNewlyPinned = pinnedNewRowIds.includes(txn.id);
                        const currentRow = { ...txn, ...(localRows[txn.id] || {}) };

                        const userObj = users.find((u) => u.id === currentRow.paid_by);
                        const accountObj = accounts.find((a) => a.id === currentRow.account_id);

                        // Derive Split Type Mode for Dropdown
                        const splitMode = deriveSplitType(currentRow, customSplitRowIds.includes(txn.id));

                        return (
                          <tr
                            key={txn.id}
                            data-testid="tabular-row"
                            data-row-id={txn.id}
                            className={`group transition-colors duration-150 ${isNewlyPinned
                                ? 'bg-emerald-50/70 hover:bg-emerald-50 border-l-4 border-emerald-500'
                                : isEditing
                                  ? 'bg-amber-50/40 hover:bg-amber-50/60'
                                  : index % 2 === 0
                                    ? 'bg-white hover:bg-stone-50/80'
                                    : 'bg-stone-50/30 hover:bg-stone-50'
                              }`}
                          >
                            {/* Index / Indicator Column */}
                            <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                              {isSaving ? (
                                <ActivityIndicator size="small" color="#059669" />
                              ) : isNewlyPinned ? (
                                <span className="inline-block px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800" title="Newly Inserted">
                                  NEW
                                </span>
                              ) : (
                                index + 1
                              )}
                            </td>

                            {/* Date */}
                            <td className="py-2 px-2 relative">
                              <button
                                type="button"
                                data-testid={`date-cell-${txn.id}`}
                                onClick={() => setActiveDatePickerTxnId(activeDatePickerTxnId === txn.id ? null : txn.id)}
                                className="w-full text-left bg-transparent hover:bg-stone-100/80 focus:bg-white focus:ring-1 focus:ring-slate-900 border border-transparent focus:border-stone-300 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none transition-all cursor-pointer"
                              >
                                {currentRow.date || ''}
                              </button>
                              {activeDatePickerTxnId === txn.id && (
                                <CalendarPopover
                                  selectedDate={currentRow.date || ''}
                                  onSelectDate={(newDate) => {
                                    handleCellChange(txn.id, 'date', newDate);
                                    handleInstantSave(txn.id, { date: newDate });
                                    setActiveDatePickerTxnId(null);
                                  }}
                                  onClose={() => setActiveDatePickerTxnId(null)}
                                />
                              )}
                            </td>

                            {/* Item / Description with Smart Auto-Complete Dropdown */}
                            <td data-testid={`item-cell-${txn.id}`} className="py-2 px-2 relative">
                              <SmartItemInput
                                value={currentRow.item || ''}
                                placeholder="Enter description..."
                                autoFocus={isNewlyPinned && editingRowId === txn.id}
                                variant="table"
                                onChangeText={(text) => handleCellChange(txn.id, 'item', text)}
                                onSelectSuggestion={(s) => {
                                  const updates: Partial<Transaction> = { item: s.item };
                                  if (s.category_id) {
                                    updates.category_id = s.category_id;
                                  }
                                  handleInstantSave(txn.id, updates);
                                }}
                                onBlur={() => handleSaveRow(txn)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSaveRow(txn)}
                              />
                            </td>

                            {/* Category Dropdown */}
                            <td className="py-2 px-2">
                              <select
                                data-testid={`category-cell-${txn.id}`}
                                value={currentRow.category_id || ''}
                                onChange={(e) => {
                                  const catId = e.target.value;
                                  handleCellChange(txn.id, 'category_id', catId);
                                  handleInstantSave(txn.id, { category_id: catId });
                                }}
                                onFocus={() => setEditingRowId(txn.id)}
                                className="w-full bg-transparent hover:bg-stone-100/80 focus:bg-white border border-transparent focus:border-stone-300 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer transition-all"
                              >
                                <option value="" disabled>Select category</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Paid By Dropdown */}
                            <td className="py-2 px-2">
                              <select
                                data-testid={`paidby-cell-${txn.id}`}
                                value={currentRow.paid_by || ''}
                                onChange={(e) => {
                                  const pId = e.target.value;
                                  const userAccounts = accounts
                                    .filter((a) => a.user_id === pId)
                                    .sort((a, b) => a.sort_order - b.sort_order);
                                  const defaultAccId = userAccounts.length > 0 ? userAccounts[0].id : currentRow.account_id;
                                  handleCellChange(txn.id, 'paid_by', pId);
                                  if (defaultAccId) {
                                    handleCellChange(txn.id, 'account_id', defaultAccId);
                                  }
                                  handleInstantSave(txn.id, { paid_by: pId, account_id: defaultAccId });
                                }}
                                onFocus={() => setEditingRowId(txn.id)}
                                className="w-full bg-transparent hover:bg-stone-100/80 focus:bg-white border border-transparent focus:border-stone-300 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer transition-all"
                              >
                                {users.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Account Dropdown */}
                            <td className="py-2 px-2">
                              <select
                                data-testid={`account-cell-${txn.id}`}
                                value={currentRow.account_id || ''}
                                onChange={(e) => {
                                  const aId = e.target.value;
                                  handleCellChange(txn.id, 'account_id', aId);
                                  handleInstantSave(txn.id, { account_id: aId });
                                }}
                                onFocus={() => setEditingRowId(txn.id)}
                                className="w-full bg-transparent hover:bg-stone-100/80 focus:bg-white border border-transparent focus:border-stone-300 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer transition-all"
                              >
                                <option value="" disabled>Select account</option>
                                {accounts.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Total Amount ($) */}
                            <td className="py-2 px-2 text-right">
                              <input
                                data-testid={`total-cell-${txn.id}`}
                                type="number"
                                step="0.01"
                                value={currentRow.total_amount !== null && currentRow.total_amount !== undefined ? currentRow.total_amount : ''}
                                onChange={(e) => {
                                  const newTot = parseFloat(e.target.value) || 0;
                                  const isCust = customSplitRowIds.includes(txn.id);
                                  const newOwed = isCust ? currentRow.owed_amount : splitMode === 'even' ? newTot / 2 : 0;
                                  handleCellChange(txn.id, 'total_amount', newTot);
                                  if (!isCust) {
                                    handleCellChange(txn.id, 'owed_amount', newOwed);
                                  }
                                }}
                                onFocus={() => setEditingRowId(txn.id)}
                                onBlur={() => handleSaveRow(txn)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSaveRow(txn)}
                                className="w-full text-right bg-transparent hover:bg-stone-100/80 focus:bg-white focus:ring-1 focus:ring-slate-900 border border-transparent focus:border-stone-300 rounded-lg px-2 py-1 text-xs font-black text-slate-900 outline-none transition-all font-mono"
                              />
                            </td>

                            {/* Split Selector Dropdown */}
                            <td className="py-2 px-2">
                              <select
                                data-testid={`split-cell-${txn.id}`}
                                value={splitMode}
                                onChange={(e) => {
                                  const mode = e.target.value;
                                  const tot = Number(currentRow.total_amount || 0);
                                  if (mode === 'even') {
                                    setCustomSplitRowIds((prev) => prev.filter((id) => id !== txn.id));
                                    handleInstantSave(txn.id, { owed_amount: tot / 2 });
                                  } else if (mode === 'none') {
                                    setCustomSplitRowIds((prev) => prev.filter((id) => id !== txn.id));
                                    handleInstantSave(txn.id, { owed_amount: 0 });
                                  } else if (mode === 'custom') {
                                    setCustomSplitRowIds((prev) => (prev.includes(txn.id) ? prev : [...prev, txn.id]));
                                    setTimeout(() => {
                                      const inputEl = document.getElementById(`owed-input-${txn.id}`) as HTMLInputElement | null;
                                      if (inputEl) {
                                        inputEl.focus();
                                        inputEl.select();
                                      }
                                    }, 50);
                                  }
                                }}
                                className="w-full bg-transparent hover:bg-stone-100/80 focus:bg-white border border-transparent focus:border-stone-300 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer transition-all"
                              >
                                <option value="even">50/50 Even</option>
                                <option value="none">Mine Only</option>
                                <option value="custom">Custom</option>
                              </select>
                            </td>

                            {/* Owed Amount ($) */}
                            <td className="py-2 px-2 text-right">
                              <input
                                id={`owed-input-${txn.id}`}
                                data-testid={`owed-cell-${txn.id}`}
                                type="number"
                                step="0.01"
                                value={currentRow.owed_amount !== null && currentRow.owed_amount !== undefined ? currentRow.owed_amount : ''}
                                onChange={(e) => {
                                  setCustomSplitRowIds((prev) => (prev.includes(txn.id) ? prev : [...prev, txn.id]));
                                  handleCellChange(txn.id, 'owed_amount', parseFloat(e.target.value) || 0);
                                }}
                                onFocus={() => setEditingRowId(txn.id)}
                                onBlur={() => handleSaveRow(txn)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSaveRow(txn)}
                                className="w-full text-right bg-transparent hover:bg-stone-100/80 focus:bg-white focus:ring-1 focus:ring-slate-900 border border-transparent focus:border-stone-300 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 outline-none transition-all font-mono"
                              />
                            </td>

                            {/* Actions */}
                            <td className="py-2 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {isSaving ? (
                                  <ActivityIndicator size="small" color="#0F172A" />
                                ) : (
                                  <button
                                    data-testid={`delete-row-${txn.id}`}
                                    onClick={() => handleDeleteClick(txn)}
                                    className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                                    title="Delete Row"
                                  >
                                    <Ionicons name="trash-outline" size={14} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <View className="bg-white rounded-3xl border border-stone-200/80 shadow-xs overflow-hidden pb-4">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={true}
                decelerationRate="fast"
                contentContainerStyle={{ minWidth: 860, paddingHorizontal: 12, paddingVertical: 12 }}
              >
                <View className="w-full">
                  {/* Native Table Header */}
                  <View className="flex-row items-center bg-stone-50 rounded-2xl py-3 px-2 border border-stone-200/60 mb-2">
                    <Text className="w-10 text-[10px] font-bold text-slate-400 uppercase text-center">#</Text>
                    <Text className="w-24 text-[10px] font-bold text-slate-600 uppercase">Date</Text>
                    <Text className="w-48 text-[10px] font-bold text-slate-600 uppercase">Item / Description</Text>
                    <Text className="w-32 text-[10px] font-bold text-slate-600 uppercase">Category</Text>
                    <Text className="w-24 text-[10px] font-bold text-slate-600 uppercase">Paid By</Text>
                    <Text className="w-28 text-[10px] font-bold text-slate-600 uppercase">Account</Text>
                    <Text className="w-24 text-[10px] font-bold text-slate-600 uppercase text-right">Total ($)</Text>
                    <Text className="w-24 text-[10px] font-bold text-slate-600 uppercase text-center">Split</Text>
                    <Text className="w-24 text-[10px] font-bold text-slate-600 uppercase text-right">Owed ($)</Text>
                    <Text className="w-14 text-[10px] font-bold text-slate-400 uppercase text-center">Del</Text>
                  </View>

                  {/* Native Table Rows */}
                  {processedTransactions.length === 0 ? (
                    <View className="py-8 items-center justify-center">
                      <Text className="text-xs font-semibold text-slate-400">No transactions match the selected filters</Text>
                    </View>
                  ) : (
                    processedTransactions.map((txn, index) => {
                      const currentRow = { ...txn, ...(localRows[txn.id] || {}) };
                      const isSaving = isSavingRow === txn.id;
                      const isNewlyPinned = pinnedNewRowIds.includes(txn.id);
                      const isEditing = editingRowId === txn.id;
                      const cat = categories.find((c) => c.id === currentRow.category_id);
                      const payer = users.find((u) => u.id === currentRow.paid_by);
                      const acc = accounts.find((a) => a.id === currentRow.account_id);
                      const splitMode = deriveSplitType(currentRow, customSplitRowIds.includes(txn.id));

                      return (
                        <View
                          key={txn.id}
                          className={`flex-row items-center py-2 px-2 rounded-xl mb-1 border ${
                            isNewlyPinned
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : isEditing
                              ? 'bg-amber-50/50 border-amber-200'
                              : index % 2 === 0
                              ? 'bg-white border-stone-100'
                              : 'bg-stone-50/40 border-stone-100'
                          }`}
                        >
                          {/* Index */}
                          <View className="w-10 items-center justify-center">
                            {isSaving ? (
                              <ActivityIndicator size="small" color="#059669" />
                            ) : isNewlyPinned ? (
                              <Text className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800">NEW</Text>
                            ) : (
                              <Text className="text-[11px] font-mono text-slate-400">{index + 1}</Text>
                            )}
                          </View>

                          {/* Date */}
                          <View className="w-24 pr-2">
                            <Text className="text-xs font-semibold text-slate-800 font-mono">{currentRow.date}</Text>
                          </View>

                          {/* Item */}
                          <View className="w-48 pr-2">
                            <TextInput
                              value={currentRow.item || ''}
                              onChangeText={(text) => handleCellChange(txn.id, 'item', text)}
                              onBlur={() => handleSaveRow(txn)}
                              className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-900"
                            />
                          </View>

                          {/* Category */}
                          <View className="w-32 pr-2">
                            <Text className="text-xs font-semibold text-slate-800 truncate" numberOfLines={1}>
                              {cat?.name || 'Category'}
                            </Text>
                          </View>

                          {/* Paid By */}
                          <View className="w-24 pr-2">
                            <Text className="text-xs font-semibold text-slate-700">{payer?.name || 'Payer'}</Text>
                          </View>

                          {/* Account */}
                          <View className="w-28 pr-2">
                            <Text className="text-xs font-medium text-slate-600 truncate" numberOfLines={1}>
                              {acc?.name || 'Account'}
                            </Text>
                          </View>

                          {/* Total Amount */}
                          <View className="w-24 pr-2 items-end">
                            <TextInput
                              keyboardType="decimal-pad"
                              value={currentRow.total_amount !== null && currentRow.total_amount !== undefined ? String(currentRow.total_amount) : ''}
                              onChangeText={(text) => {
                                const newTot = parseFloat(text) || 0;
                                const isCust = customSplitRowIds.includes(txn.id);
                                const newOwed = isCust ? currentRow.owed_amount : splitMode === 'even' ? newTot / 2 : 0;
                                handleCellChange(txn.id, 'total_amount', newTot);
                                if (!isCust) handleCellChange(txn.id, 'owed_amount', newOwed);
                              }}
                              onBlur={() => handleSaveRow(txn)}
                              className="w-full text-right bg-stone-50 border border-stone-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 font-mono"
                            />
                          </View>

                          {/* Split Type */}
                          <View className="w-24 pr-2 items-center">
                            <Text className="text-xs font-bold text-slate-700">
                              {splitMode === 'even' ? '50/50' : splitMode === 'none' ? 'Mine' : 'Custom'}
                            </Text>
                          </View>

                          {/* Owed Amount */}
                          <View className="w-24 pr-2 items-end">
                            <Text className="text-xs font-bold text-emerald-700 font-mono">
                              ${formatMoney(currentRow.owed_amount, 2)}
                            </Text>
                          </View>

                          {/* Delete */}
                          <View className="w-14 items-center justify-center">
                            <AppPressable
                              onPress={() => handleDeleteClick(txn)}
                              haptic="medium"
                              className="p-1.5 rounded-lg bg-rose-50 border border-rose-100"
                            >
                              <Ionicons name="trash-outline" size={13} color="#DC2626" />
                            </AppPressable>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Redesigned Clean Delete Confirmation Modal */}
      <DeleteConfirmationModal
        visible={deletingTxn !== null}
        itemTitle={deletingTxn?.item}
        amount={Number(deletingTxn?.total_amount || 0)}
        onClose={() => setDeletingTxn(null)}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
      />

      {/* Export to Excel (.xlsx) Modal */}
      <ExportExcelModal
        visible={showExportModal}
        onClose={() => setShowExportModal(false)}
        selectedDate={selectedDate}
        monthTransactions={processedTransactions}
        categories={categories}
        users={users}
        accounts={accounts}
      />
    </View>
  );
}
