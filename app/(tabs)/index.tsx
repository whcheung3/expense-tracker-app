import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, Text, ScrollView, useWindowDimensions, Platform } from 'react-native';
import { AppPressable } from '@/components/AppPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/lib/app-store';
import { calculateSettlement } from '@/lib/settlement';
import { api } from '@/lib/api';
import { format, getMonth } from 'date-fns';
import { parseLocalDate, isTxnInMonth, formatMonthKey, getTorontoGreeting } from '@/lib/date-utils';
import { router, useFocusEffect } from 'expo-router';
import { Header } from '@/components/Header';
import { SpendingAnalyticsChart } from '@/components/SpendingAnalyticsChart';
import { MultiMonthComparisonChart } from '@/components/MultiMonthComparisonChart';
import { MonthSelectorBar } from '@/components/MonthSelectorBar';
import { RecentTransactionsWidget } from '@/components/RecentTransactionsWidget';
import { formatCurrency } from '@/lib/format';
import { scrollToTop } from '@/lib/scroll-utils';
import type { Category, Transaction } from '@/lib/types';

export { getTorontoGreeting } from '@/lib/date-utils';

export interface CategoryPerformance {
  category: Category;
  monthlySpend: number;
  ytdAverage: number;
  allocation: number;
}

/**
 * Per-category spend for the selected month alongside its year-to-date monthly
 * average, ranked by this month's spend.
 *
 * Kept as a standalone pure function — it depends on nothing but its arguments,
 * so the ranking rules (spend descending, and dropping categories with neither
 * spend this month nor any year-to-date history) can be exercised directly.
 */
export function computeCategoryPerformance(
  transactions: Transaction[],
  selectedDate: Date,
  categories: Category[],
  totalMonthlySpend: number
): CategoryPerformance[] {
  const currentYear = selectedDate.getFullYear();
  const selectedMonth = selectedDate.getMonth();
  const monthsElapsed = selectedMonth + 1;

  const ytdSpend: Record<string, number> = {};
  const monthlySpend: Record<string, number> = {};

  transactions.forEach(txn => {
    const tDate = parseLocalDate(txn.date);
    const tYear = tDate.getFullYear();
    const tMonth = tDate.getMonth();
    if (tYear === currentYear && tMonth <= selectedMonth) {
      ytdSpend[txn.category_id] = (ytdSpend[txn.category_id] || 0) + Number(txn.total_amount);
    }
    if (isTxnInMonth(txn.date, selectedDate)) {
      monthlySpend[txn.category_id] = (monthlySpend[txn.category_id] || 0) + Number(txn.total_amount);
    }
  });

  return categories.map(cat => {
    const mSpend = monthlySpend[cat.id] || 0;
    const ySpend = ytdSpend[cat.id] || 0;
    const yAvg = ySpend / monthsElapsed;
    const allocation = totalMonthlySpend > 0 ? (mSpend / totalMonthlySpend) * 100 : 0;
    return { category: cat, monthlySpend: mSpend, ytdAverage: yAvg, allocation };
  }).filter(cp => cp.monthlySpend > 0 || cp.ytdAverage > 0)
    .sort((a, b) => b.monthlySpend - a.monthlySpend);
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  
  const { 
    users, 
    transactions, 
    accounts, 
    categories,
    categoryBudgets,
    selectedDate,
    setSelectedDate,
    monthlyCache,
    isLoading, 
    fetchInitialData,
    fetchMonthData,
    refreshSummary,
    subscribeToTransactions,
    unsubscribeFromTransactions
  } = useAppStore();

  // Background refresh, month data sync, and scroll-to-top on tab focus
  useFocusEffect(
    React.useCallback(() => {
      const key = formatMonthKey(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      if (!monthlyCache[key]) {
        fetchMonthData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
      }
      scrollToTop(scrollViewRef);
    }, [selectedDate, fetchMonthData, monthlyCache])
  );

  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    fetchInitialData(selectedDate.getFullYear(), selectedDate.getMonth() + 1);
    subscribeToTransactions();
    return () => unsubscribeFromTransactions();
  }, []);

  const handleSelectMonth = (date: Date) => {
    setSelectedDate(date);
  };

  // Filter transactions for selected month
  const monthlyTransactions = useMemo(() => {
    return transactions.filter(t => isTxnInMonth(t.date, selectedDate));
  }, [transactions, selectedDate]);

  // Total household spending this month
  const totalMonthlySpend = useMemo(() => {
    return monthlyTransactions.reduce((sum, t) => sum + Number(t.total_amount), 0);
  }, [monthlyTransactions]);

  // Settlement for the selected month
  const settlement = calculateSettlement(monthlyTransactions, users);
  const netAmount = Math.abs(settlement.net);
  const { me, partner, debtor, creditor } = settlement;

  const payerName = debtor?.name || '';
  const receiverName = creditor?.name || '';
  const heroLabel = debtor && creditor
    ? `${payerName.toUpperCase()} OWES ${receiverName.toUpperCase()}`
    : 'ALL SETTLED UP';

  // Category breakdown calculation
  const categoryPerformance = useMemo(
    () => computeCategoryPerformance(transactions, selectedDate, categories, totalMonthlySpend),
    [transactions, selectedDate, categories, totalMonthlySpend]
  );

  const greeting = getTorontoGreeting();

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
          
          {/* Main Left Column (flex-1, max-w-[880px]) */}
          <View className="flex-1 max-w-[880px] w-full">
            
            {/* Top Greeting & Header with Toronto Time */}
            <Header 
              title={`${greeting}, ${me?.name || 'there'}`} 
              subtitle={`${format(selectedDate, 'MMMM yyyy')} overview`}
            />

            {/* Drag-to-Scroll Month Selector Bar */}
            <MonthSelectorBar 
              selectedDate={selectedDate} 
              onSelectMonth={handleSelectMonth} 
            />

            {/* Box 1: Tailored Expense Analytics Chart (Category Donut / Budget Tracking / Split) */}
            <SpendingAnalyticsChart 
              transactions={transactions}
              categories={categories}
              users={users}
              categoryBudgets={categoryBudgets}
              selectedDate={selectedDate}
              isPrivate={isPrivate}
              isLoading={isLoading}
            />

            {/* Box 2: Multi-Month Historical Comparison Chart (6M Bar Trend & Category Shifts) */}
            <MultiMonthComparisonChart
              selectedDate={selectedDate}
              categories={categories}
              isPrivate={isPrivate}
              onSelectMonth={handleSelectMonth}
            />

          </View>

          {/* Right Rail (w-full lg:w-[340px] xl:w-[380px]) */}
          <View className="w-full lg:w-[340px] xl:w-[380px]">
            {/* Quick Settle Up Summary Card */}
            <View className="bg-white rounded-3xl p-6 border border-stone-200/80 shadow-xs mb-6">
              <View className="flex-row items-center justify-between mb-4 pb-3 border-b border-stone-100">
                <View>
                  <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider">Household Balance</Text>
                  <Text testID="balance-card-month" className="text-sm font-bold text-slate-900 mt-0.5">{format(selectedDate, 'MMMM yyyy')}</Text>
                </View>
                <View className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center">
                  <Ionicons name="people" size={16} color="#475569" />
                </View>
              </View>

              <View className="flex-col gap-2.5 mb-5">
                <View testID="balance-row-partner-owes" className="flex-row justify-between items-center py-2 px-3 rounded-xl bg-stone-50 border border-stone-100">
                  <Text className="text-xs text-slate-600 font-medium">{partner?.name || 'Partner'} owes</Text>
                  <Text className="text-xs font-bold text-slate-900">{formatCurrency(settlement.owedToMe, 2)}</Text>
                </View>
                <View testID="balance-row-me-owes" className="flex-row justify-between items-center py-2 px-3 rounded-xl bg-stone-50 border border-stone-100">
                  <Text className="text-xs text-slate-600 font-medium">{me?.name || 'Me'} owes</Text>
                  <Text className="text-xs font-bold text-slate-900">{formatCurrency(settlement.owedToPartner, 2)}</Text>
                </View>
              </View>

              {/* Status Banner */}
              <View className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80">
                <Text className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Status</Text>
                <Text testID="settlement-status" className="text-sm font-black text-amber-950 mt-0.5">{heroLabel}</Text>
                {netAmount > 0 && (
                  <Text testID="settlement-balance" className="text-xs font-bold text-amber-900 mt-1">
                    Balance: {formatCurrency(netAmount, 2)} CAD
                  </Text>
                )}
              </View>
            </View>

            {/* Real Data: Always Latest 5 Transactions Widget */}
            <RecentTransactionsWidget 
              categories={categories}
              users={users}
              accounts={accounts}
              isPrivate={isPrivate}
            />
          </View>

        </View>
      </ScrollView>
    </View>
  );
}
