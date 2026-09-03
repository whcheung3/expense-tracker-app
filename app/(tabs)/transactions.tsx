import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Platform, ActivityIndicator } from 'react-native';
import { AppPressable } from '@/components/AppPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/lib/app-store';
import { format } from 'date-fns';
import { parseLocalDate, formatMonthKey } from '@/lib/date-utils';
import { api } from '@/lib/api';
import { CATEGORY_META } from '@/lib/constants';
import { CategorySelectorBar } from '@/components/CategorySelectorBar';
import { Header } from '@/components/Header';
import { FilterPopover } from '@/components/FilterPopover';
import { DeleteConfirmationModal } from '@/components/DeleteConfirmationModal';
import { MonthSelectorBar } from '@/components/MonthSelectorBar';
import { formatCurrency, formatExpenseDisplay } from '@/lib/format';
import { scrollToTop } from '@/lib/scroll-utils';
import { toast } from '@/lib/toast-store';
import { useFocusEffect, router, useLocalSearchParams } from 'expo-router';
import type { Transaction } from '@/lib/types';

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const { openId, filterCategory, filterUser, filterAccount, ts } = useLocalSearchParams<{
    openId?: string;
    filterCategory?: string;
    filterUser?: string;
    filterAccount?: string;
    ts?: string;
  }>();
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
    refreshTransactions,
    refreshAccounts,
    deleteTransaction
  } = useAppStore();

  useEffect(() => {
    fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
  }, []);

  const handleSelectMonth = (date: Date) => {
    setSelectedDate(date);
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedQuickFilter, setSelectedQuickFilter] = useState('All');
  type SortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
  const [sortType, setSortType] = useState<SortOption>('date_desc');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [expandedTxnId, setExpandedTxnId] = useState<string | null>(null);
  const [deletingTxn, setDeletingTxn] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Auto-expand, reset filters, or apply targeted redirect filters
  useEffect(() => {
    if (openId) {
      // 1. Reset all filters and search query so the target transaction is NEVER blocked
      setSearchQuery('');
      setSelectedQuickFilter('All');
      setSelectedCategories([]);
      setSelectedAccounts([]);
      setSelectedUsers([]);
      setExpandedTxnId(openId);

      // 2. Ensure Month is set to transaction's month
      const target = transactions.find((t) => t.id === openId);
      if (target) {
        const d = parseLocalDate(target.date);
        if (d.getFullYear() !== selectedDate.getFullYear() || d.getMonth() !== selectedDate.getMonth()) {
          setSelectedDate(d);
        }
      } else {
        api.getTransactionById(openId).then((fetched) => {
          if (fetched) {
            const d = parseLocalDate(fetched.date);
            setSelectedDate(d);
          }
        }).catch(() => {});
      }

      // 3. Smooth scroll to center
      if (Platform.OS === 'web') {
        setTimeout(() => {
          const el = document.getElementById(`txn-${openId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 250);
      }
    } else if (filterCategory) {
      // Clear other filters and activate category filter in-sync with Category Bar
      const cat = categories.find((c) => c.id === filterCategory);
      setSearchQuery('');
      setSelectedQuickFilter(cat ? cat.name : 'All');
      setSelectedCategories([filterCategory]);
      setSelectedAccounts([]);
      setSelectedUsers([]);
      setExpandedTxnId(null);
      scrollToTop(scrollViewRef);
    } else if (filterUser) {
      // Clear other filters and activate user filter
      setSearchQuery('');
      setSelectedQuickFilter('All');
      setSelectedCategories([]);
      setSelectedAccounts([]);
      setSelectedUsers([filterUser]);
      setExpandedTxnId(null);
      scrollToTop(scrollViewRef);
    } else if (filterAccount) {
      // Clear other filters and activate account filter
      setSearchQuery('');
      setSelectedQuickFilter('All');
      setSelectedCategories([]);
      setSelectedAccounts([filterAccount]);
      setSelectedUsers([]);
      setExpandedTxnId(null);
      scrollToTop(scrollViewRef);
    }
  }, [openId, filterCategory, filterUser, filterAccount, ts, categories, transactions]);

  // Background refresh, month sync, and scroll-to-top on tab focus
  useFocusEffect(
    React.useCallback(() => {
      const key = formatMonthKey(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      if (!monthlyCache[key]) {
        fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      }
      if (!openId) {
        scrollToTop(scrollViewRef);
      }
    }, [selectedDate, fetchMonthData, openId, monthlyCache])
  );

  const [isAllMonths, setIsAllMonths] = useState(false);
  const [allTimeSearchResults, setAllTimeSearchResults] = useState<Transaction[] | null>(null);
  const [isSearchingAllTime, setIsSearchingAllTime] = useState(false);

  // All-time search effect: query database across all history when isAllMonths is true and searchQuery is non-empty
  useEffect(() => {
    const q = searchQuery.trim();
    if (!isAllMonths || !q) {
      setAllTimeSearchResults(null);
      setIsSearchingAllTime(false);
      return;
    }

    let isMounted = true;
    setIsSearchingAllTime(true);

    api.searchTransactions(q).then((results) => {
      if (isMounted) {
        setAllTimeSearchResults(results);
        setIsSearchingAllTime(false);
      }
    }).catch(() => {
      if (isMounted) {
        // Fallback to local filtering
        const qLower = q.toLowerCase();
        const matchingCatIds = categories
          .filter((c) => c.name.toLowerCase().includes(qLower))
          .map((c) => c.id);
        const fallback = transactions.filter(
          (t) => t.item.toLowerCase().includes(qLower) || matchingCatIds.includes(t.category_id)
        );
        setAllTimeSearchResults(fallback);
        setIsSearchingAllTime(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isAllMonths, searchQuery, categories, transactions]);

  // Source transactions: if isAllMonths with search, use all-time results; otherwise current month's transactions
  const baseTransactions = useMemo(() => {
    if (!isAllMonths || !searchQuery.trim()) {
      return transactions;
    }
    if (allTimeSearchResults !== null) {
      return allTimeSearchResults;
    }
    // Optimistic immediate filter while async query resolves
    const q = searchQuery.trim().toLowerCase();
    const matchingCatIds = categories
      .filter((c) => c.name.toLowerCase().includes(q))
      .map((c) => c.id);
    return transactions.filter(
      (txn) => txn.item.toLowerCase().includes(q) || matchingCatIds.includes(txn.category_id)
    );
  }, [isAllMonths, searchQuery, allTimeSearchResults, transactions, categories]);

  const filteredTransactions = useMemo(() => {
    return baseTransactions.filter((txn) => {
      // Search query filter (ensures immediate synchronous match in unit tests and UI)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const catName = categories.find((c) => c.id === txn.category_id)?.name || '';
        const matchItem = txn.item.toLowerCase().includes(q);
        const matchCat = catName.toLowerCase().includes(q);
        if (!matchItem && !matchCat) return false;
      }

      // Quick Category Filter
      if (selectedQuickFilter !== 'All') {
        const catName = categories.find((c) => c.id === txn.category_id)?.name || '';
        if (catName.toLowerCase() !== selectedQuickFilter.toLowerCase()) {
          return false;
        }
      }

      // Detailed Multi-select Filters
      if (selectedCategories.length > 0 && !selectedCategories.includes(txn.category_id)) {
        return false;
      }
      if (selectedAccounts.length > 0 && !selectedAccounts.includes(txn.account_id)) {
        return false;
      }
      if (selectedUsers.length > 0 && !selectedUsers.includes(txn.paid_by)) {
        return false;
      }

      return true;
    });
  }, [baseTransactions, searchQuery, selectedQuickFilter, selectedCategories, selectedAccounts, selectedUsers, categories]);

  // Group transactions by date string or amount ranking
  const groupedTransactions = useMemo(() => {
    const sorted = [...filteredTransactions].sort((a, b) => {
      if (sortType === 'date_desc') {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
      if (sortType === 'date_asc') {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      }
      if (sortType === 'amount_desc') {
        return Number(b.total_amount) - Number(a.total_amount);
      }
      if (sortType === 'amount_asc') {
        return Number(a.total_amount) - Number(b.total_amount);
      }
      return 0;
    });

    const groups: Record<string, typeof transactions> = {};

    if (sortType.startsWith('amount')) {
      const label =
        sortType === 'amount_desc'
          ? 'Ranked by Amount (Highest First)'
          : 'Ranked by Amount (Lowest First)';
      groups[label] = sorted;
    } else {
      sorted.forEach((txn) => {
        const dateKey = format(parseLocalDate(txn.date), 'MMMM d, yyyy');
        if (!groups[dateKey]) groups[dateKey] = [];
        groups[dateKey].push(txn);
      });
    }

    return groups;
  }, [filteredTransactions, sortType]);

  const handleToggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAccount = (id: string) => {
    setSelectedAccounts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleUser = (id: string) => {
    setSelectedUsers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectQuickCategory = (filterName: string) => {
    setSelectedQuickFilter(filterName);
    if (filterName === 'All') {
      setSelectedCategories([]);
    } else {
      const targetCat = categories.find((c) => c.name.toLowerCase() === filterName.toLowerCase());
      setSelectedCategories(targetCat ? [targetCat.id] : []);
    }
  };

  const handleClearFilters = () => {
    setSelectedCategories([]);
    setSelectedAccounts([]);
    setSelectedUsers([]);
    setSelectedQuickFilter('All');
    setSearchQuery('');
  };

  const handleDelete = (id: string) => {
    const txn = (allTimeSearchResults || transactions).find((t) => t.id === id) || transactions.find((t) => t.id === id);
    if (txn) {
      setDeletingTxn(txn);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTxn) return;
    setIsDeleting(true);
    try {
      await deleteTransaction(deletingTxn.id);
      setAllTimeSearchResults((prev) => prev ? prev.filter((t) => t.id !== deletingTxn.id) : null);
      toast.info('Transaction deleted');
    } catch (e: any) {
      toast.error('Failed to delete transaction');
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
        {/* Centered Canvas Grid */}
        <View className="w-full max-w-[1440px] mx-auto flex-col lg:flex-row items-start justify-center gap-6 lg:gap-8">

          {/* Main Left Column (flex-1 max-w-[880px]) */}
          <View className="flex-1 max-w-[880px] w-full">

            {/* Top Header */}
            <Header
              title="Transactions"
              subtitle="Household expense records"
            />

            {/* Drag-to-Scroll Month Selector Bar */}
            <MonthSelectorBar
              selectedDate={selectedDate}
              onSelectMonth={(d) => {
                setIsAllMonths(false);
                handleSelectMonth(d);
              }}
            />

            {/* Quick Search & Filter Chips Bar */}
            <View className="flex-col gap-3 mb-6 relative z-40" style={{ zIndex: 40 } as any}>
              {/* Search input & Sort Dropdown Row */}
              <View className="flex-row items-center gap-2.5 relative z-40" style={{ zIndex: 40 } as any}>
                <View className="flex-1 flex-row items-center bg-white rounded-2xl px-4 py-3 border border-stone-200/80 shadow-2xs">
                  <Ionicons name="search-outline" size={17} color="#94A3B8" />
                  <TextInput
                    placeholder="Search transactions, merchants, or categories..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholderTextColor="#94A3B8"
                    className="flex-1 text-xs md:text-sm text-slate-900 ml-2.5 py-0 font-medium"
                    style={{ outlineStyle: 'none' } as any}
                  />
                  {searchQuery !== '' && (
                    <AppPressable
                      onPress={() => setSearchQuery('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      haptic="selection"
                    >
                      <Ionicons name="close-circle" size={16} color="#94A3B8" />
                    </AppPressable>
                  )}
                </View>

                {/* Sort Dropdown / Popover Button */}
                <View className="relative z-50" style={{ zIndex: 50 } as any}>
                  <AppPressable
                    testID="transactions-sort-trigger"
                    onPress={() => setShowSortMenu(!showSortMenu)}
                    haptic="selection"
                    className="px-3.5 py-3 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:bg-stone-50 flex-row items-center gap-1.5 transition-all"
                  >
                    <Ionicons
                      name={
                        sortType === 'date_desc'
                          ? 'arrow-down'
                          : sortType === 'date_asc'
                            ? 'arrow-up'
                            : sortType === 'amount_desc'
                              ? 'trending-down-outline'
                              : 'trending-up-outline'
                      }
                      size={14}
                      color="#0F172A"
                    />
                    <Text className="text-xs font-bold text-slate-900 hidden sm:inline">
                      {sortType === 'date_desc' && 'Date (Newest)'}
                      {sortType === 'date_asc' && 'Date (Oldest)'}
                      {sortType === 'amount_desc' && 'Amount (Highest)'}
                      {sortType === 'amount_asc' && 'Amount (Lowest)'}
                    </Text>
                    <Ionicons name="chevron-down" size={12} color="#94A3B8" />
                  </AppPressable>

                  {/* Backdrop and Dropdown Menu */}
                  {showSortMenu && (
                    <>
                      {Platform.OS === 'web' && (
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setShowSortMenu(false)}
                          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 45 }}
                        />
                      )}
                      <View
                        className="absolute right-0 top-12 z-50 bg-white rounded-2xl p-1.5 border border-stone-200/90 shadow-2xl min-w-[205px]"
                        style={{ zIndex: 50, elevation: 10 } as any}
                      >
                        {[
                          { key: 'date_desc', label: 'Date (Newest first)', icon: 'arrow-down' },
                          { key: 'date_asc', label: 'Date (Oldest first)', icon: 'arrow-up' },
                          { key: 'amount_desc', label: 'Amount (Highest first)', icon: 'trending-down-outline' },
                          { key: 'amount_asc', label: 'Amount (Lowest first)', icon: 'trending-up-outline' },
                        ].map((opt) => (
                          <AppPressable
                            key={opt.key}
                            testID={`sort-option-${opt.key}`}
                            onPress={() => {
                              setSortType(opt.key as any);
                              setShowSortMenu(false);
                            }}
                            className={`flex-row items-center justify-between px-3 py-2 rounded-xl transition-all ${sortType === opt.key ? 'bg-slate-900' : 'hover:bg-stone-50'
                              }`}
                          >
                            <View className="flex-row items-center gap-2">
                              <Ionicons
                                name={opt.icon as any}
                                size={13}
                                color={sortType === opt.key ? '#FFFFFF' : '#64748B'}
                              />
                              <Text
                                className={`text-xs font-semibold ${sortType === opt.key ? 'text-white font-bold' : 'text-slate-700'
                                  }`}
                              >
                                {opt.label}
                              </Text>
                            </View>
                            {sortType === opt.key && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
                          </AppPressable>
                        ))}
                      </View>
                    </>
                  )}
                </View>
              </View>

              {/* Category Filter Bar with Drag-to-Scroll & Arrow Buttons */}
              <CategorySelectorBar
                selectedFilter={selectedQuickFilter}
                onSelectFilter={handleSelectQuickCategory}
              />
            </View>

            {/* Search Status Banner */}
            {searchQuery.trim() !== '' && (
              <View className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl px-4 py-2.5 mb-5 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2 flex-1 mr-2">
                  <Ionicons name={isAllMonths ? 'globe-outline' : 'calendar-outline'} size={15} color="#059669" />
                  <Text className="text-xs font-semibold text-emerald-900" numberOfLines={1}>
                    {isAllMonths
                      ? `All-time search for "${searchQuery}" (${filteredTransactions.length} ${filteredTransactions.length === 1 ? 'record' : 'records'})`
                      : `Searching ${format(selectedDate, 'MMM yyyy')} for "${searchQuery}" (${filteredTransactions.length} ${filteredTransactions.length === 1 ? 'record' : 'records'})`}
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  {!isAllMonths ? (
                    <AppPressable
                      testID="search-all-time-btn"
                      onPress={() => setIsAllMonths(true)}
                      haptic="selection"
                      className="px-2.5 py-1 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-full transition-all"
                    >
                      <Text className="text-[11px] font-bold text-emerald-800">Search All</Text>
                    </AppPressable>
                  ) : (
                    <AppPressable
                      testID="search-current-month-btn"
                      onPress={() => setIsAllMonths(false)}
                      haptic="selection"
                      className="px-2.5 py-1 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-full transition-all"
                    >
                      <Text className="text-[11px] font-bold text-emerald-800">{format(selectedDate, 'MMM yyyy')}</Text>
                    </AppPressable>
                  )}
                </View>
              </View>
            )}

            {/* Date-Grouped Transaction Cards */}
            {isLoading ? (
              <View className="bg-white rounded-3xl p-12 items-center justify-center border border-stone-200/70 shadow-xs">
                <ActivityIndicator size="large" color="#059669" className="mb-3" />
                <Text className="text-xs font-semibold text-slate-400">Loading transactions...</Text>
              </View>
            ) : filteredTransactions.length === 0 ? (
              <View className="bg-white rounded-3xl p-8 border border-stone-200/80 shadow-xs items-center justify-center">
                <Ionicons name="receipt-outline" size={40} color="#CBD5E1" />
                <Text className="text-sm font-bold text-slate-800 mt-3">
                  No transactions found
                </Text>
                <Text className="text-xs text-slate-400 mt-1 mb-4 text-center">
                  Try adjusting your search or filters to see more results
                </Text>
                <AppPressable
                  onPress={handleClearFilters}
                  haptic="medium"
                  className="px-4 py-2 rounded-full bg-slate-900"
                >
                  <Text className="text-xs font-semibold text-white">Reset Filters</Text>
                </AppPressable>
              </View>
            ) : (
              <View className="flex-col gap-6">
                {Object.entries(groupedTransactions).map(([dateLabel, txns]) => (
                  <View key={dateLabel} testID={`transaction-group-${dateLabel}`} className="flex-col gap-2">
                    {/* Date Label Header */}
                    <Text testID="transaction-group-header" className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                      {dateLabel}
                    </Text>

                    {/* Card container for this date */}
                    <View className="bg-white rounded-3xl border border-stone-200/80 shadow-2xs overflow-hidden divide-y divide-stone-100">
                      {txns.map((txn) => (
                        <TransactionRowItem
                          key={txn.id}
                          txn={txn}
                          category={categories.find((c) => c.id === txn.category_id)}
                          paidBy={users.find((u) => u.id === txn.paid_by)}
                          account={accounts.find((a) => a.id === txn.account_id)}
                          isExpanded={expandedTxnId === txn.id}
                          onToggle={() => setExpandedTxnId(expandedTxnId === txn.id ? null : txn.id)}
                          onDelete={handleDelete}
                        />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}

          </View>

          {/* Right Column: Wealthsimple Filter Sidebar & Summary (w-full lg:w-[340px] xl:w-[380px]) */}
          <View className="w-full lg:w-[340px] xl:w-[380px]">
            {/* Filter Popover Panel */}
            <FilterPopover
              categories={categories}
              accounts={accounts}
              users={users}
              selectedCategories={selectedCategories}
              selectedAccounts={selectedAccounts}
              selectedUsers={selectedUsers}
              onToggleCategory={handleToggleCategory}
              onToggleAccount={handleToggleAccount}
              onToggleUser={handleToggleUser}
              onClearAll={handleClearFilters}
            />
          </View>

        </View>
      </ScrollView>

      {/* Tailwind Styled Delete Confirmation Modal */}
      <DeleteConfirmationModal
        visible={!!deletingTxn}
        itemTitle={deletingTxn?.item}
        amount={deletingTxn?.total_amount}
        isDeleting={isDeleting}
        onClose={() => setDeletingTxn(null)}
        onConfirm={handleConfirmDelete}
      />
    </View>
  );
}

interface TransactionRowItemProps {
  txn: Transaction;
  category: any;
  paidBy: any;
  account: any;
  isExpanded: boolean;
  onToggle: () => void;
  onDelete: (id: string) => void;
}

const TransactionRowItem = React.memo(function TransactionRowItem({
  txn,
  category,
  paidBy,
  account,
  isExpanded,
  onToggle,
  onDelete,
}: TransactionRowItemProps) {
  const catMeta = CATEGORY_META[category?.name || 'Other'] || CATEGORY_META['Other'];

  const totalAmt = Number(txn.total_amount || 0);
  const owedAmt = Number(txn.owed_amount ?? totalAmt / 2);
  let splitTypeLabel = '50/50 Even Split';
  let owedDisplay = `${formatCurrency(owedAmt, 2)} CAD`;

  if (owedAmt === 0) {
    splitTypeLabel = 'Mine Only';
    owedDisplay = '$0.00 CAD (Personal)';
  } else if (Math.abs(owedAmt - totalAmt / 2) < 0.01) {
    splitTypeLabel = '50/50 Even Split';
    owedDisplay = `${formatCurrency(owedAmt, 2)} CAD`;
  } else if (Math.abs(owedAmt - totalAmt) < 0.01) {
    splitTypeLabel = 'Custom Split (100%)';
    owedDisplay = `${formatCurrency(owedAmt, 2)} CAD (Full)`;
  } else {
    splitTypeLabel = 'Custom Split';
    owedDisplay = `${formatCurrency(owedAmt, 2)} CAD`;
  }

  const { text: expenseText, isRefund, isZero } = formatExpenseDisplay(txn.total_amount);

  return (
    <View
      testID={`transaction-row-${txn.id}`}
      nativeID={`txn-${txn.id}`}
      {...(Platform.OS === 'web' ? { id: `txn-${txn.id}` } : {})}
      className={`transition-all duration-300 ${
        isExpanded ? 'bg-stone-50/90 ring-1 ring-slate-900/10' : 'hover:bg-stone-50/70'
      }`}
    >
      {/* Main Clickable Row */}
      <AppPressable
        testID={`transaction-toggle-${txn.id}`}
        onPress={onToggle}
        haptic="light"
        className="flex-row items-center justify-between p-4"
      >
        {/* Left: Category Icon & Details */}
        <View className="flex-row items-center gap-3.5 flex-1 shrink min-w-0 pr-3">
          <View
            className="w-10 h-10 rounded-2xl items-center justify-center shadow-2xs shrink-0"
            style={{ backgroundColor: catMeta.bg }}
          >
            <Ionicons name={catMeta.icon as any} size={18} color={catMeta.color} />
          </View>
          <View className="flex-1 shrink min-w-0 pr-2">
            <Text className="text-xs md:text-sm font-bold text-slate-900 leading-snug">
              {txn.item}
            </Text>
            <View className="flex-row items-center flex-wrap gap-1 mt-0.5">
              <Text className="text-[11px] text-slate-400 font-medium leading-tight">
                {format(parseLocalDate(txn.date), 'MMM d')} • {paidBy?.name} • {account?.name || 'Account'}
              </Text>
            </View>
          </View>
        </View>

        {/* Right: Amount & Chevron */}
        <View className="flex-row items-center gap-3 shrink-0">
          <View className="items-end">
            <Text
              className={`text-xs md:text-sm font-bold ${
                isRefund
                  ? 'text-emerald-600'
                  : isZero
                  ? 'text-slate-500'
                  : 'text-slate-900'
              }`}
            >
              {expenseText}
            </Text>
            <Text className="text-[10px] text-slate-400 font-medium">CAD</Text>
          </View>
          <Ionicons
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={16}
            color="#94A3B8"
          />
        </View>
      </AppPressable>

      {/* Expanded Detail Panel */}
      {isExpanded && (
        <View
          testID={`transaction-detail-${txn.id}`}
          className="bg-stone-50/90 p-4 border-t border-stone-100 flex-col gap-3"
        >
          <View className="flex-row flex-wrap justify-between gap-3 text-xs">
            <View>
              <Text className="text-[10px] font-bold text-slate-400 uppercase">Category</Text>
              <Text className="text-xs font-semibold text-slate-800">{category?.name || 'Uncategorized'}</Text>
            </View>
            <View>
              <Text className="text-[10px] font-bold text-slate-400 uppercase">Paid By</Text>
              <Text className="text-xs font-semibold text-slate-800">{paidBy?.name || 'Unknown'}</Text>
            </View>
            <View>
              <Text className="text-[10px] font-bold text-slate-400 uppercase">Payment Account</Text>
              <Text className="text-xs font-semibold text-slate-800">{account?.name || 'Cash'}</Text>
            </View>
            <View>
              <Text className="text-[10px] font-bold text-slate-400 uppercase">Split Type</Text>
              <Text className="text-xs font-semibold text-slate-800">
                {splitTypeLabel}
              </Text>
            </View>
            <View>
              <Text className="text-[10px] font-bold text-slate-400 uppercase">Amount Owed</Text>
              <Text className="text-xs font-bold text-emerald-700">
                {owedDisplay}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View className="flex-row items-center justify-end gap-2 pt-2 border-t border-stone-200/60">
            <AppPressable
              testID={`transaction-edit-${txn.id}`}
              onPress={() => router.navigate(`/add?editId=${txn.id}`)}
              haptic="light"
              className="px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-900 flex-row items-center gap-1.5 hover:bg-slate-800 transition-all"
            >
              <Ionicons name="pencil-outline" size={13} color="#FFFFFF" />
              <Text className="text-xs font-semibold text-white">Edit</Text>
            </AppPressable>

            <AppPressable
              testID={`transaction-delete-${txn.id}`}
              onPress={() => onDelete(txn.id)}
              haptic="medium"
              className="px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 flex-row items-center gap-1.5 hover:bg-rose-100 transition-all"
            >
              <Ionicons name="trash-outline" size={13} color="#DC2626" />
              <Text className="text-xs font-semibold text-rose-700">Delete</Text>
            </AppPressable>
          </View>
        </View>
      )}
    </View>
  );
});
