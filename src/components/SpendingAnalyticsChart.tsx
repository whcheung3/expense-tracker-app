import React, { useState, useMemo } from 'react';
import { View, Text, useWindowDimensions, Platform, ActivityIndicator } from 'react-native';
import { AppPressable } from './AppPressable';
import Svg, { Path } from 'react-native-svg';
import { format } from 'date-fns';
import { Transaction, Category, User, CategoryBudget } from '../lib/types';
import { CATEGORY_META } from '../lib/constants';
import { isTxnInMonth } from '../lib/date-utils';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, formatInt } from '../lib/format';
import { router } from 'expo-router';

interface SpendingAnalyticsChartProps {
  transactions: Transaction[];
  categories: Category[];
  users: User[];
  categoryBudgets?: CategoryBudget[];
  selectedDate: Date;
  isPrivate?: boolean;
  isLoading?: boolean;
}

type ChartViewMode = 'category' | 'budget' | 'split';

export function SpendingAnalyticsChart({
  transactions,
  categories,
  users,
  categoryBudgets = [],
  selectedDate,
  isPrivate = false,
  isLoading = false,
}: SpendingAnalyticsChartProps) {
  const { width } = useWindowDimensions();
  const [viewMode, setViewMode] = useState<ChartViewMode>('category');
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  // Filter out settlement transactions for the selected month
  const monthlyTxns = useMemo(() => {
    return transactions.filter(
      (t) => isTxnInMonth(t.date, selectedDate) && !t.item.startsWith('Settle Up')
    );
  }, [transactions, selectedDate]);

  // Total monthly spend
  const totalSpend = useMemo(() => {
    return monthlyTxns.reduce((sum, t) => sum + Number(t.total_amount || 0), 0);
  }, [monthlyTxns]);

  // Category breakdown calculation — includes ALL 19 categories
  const categoryData = useMemo(() => {
    const catMap: Record<string, { category: Category; total: number; count: number }> = {};

    categories.forEach((cat) => {
      catMap[cat.id] = { category: cat, total: 0, count: 0 };
    });

    monthlyTxns.forEach((txn) => {
      if (catMap[txn.category_id]) {
        catMap[txn.category_id].total += Number(txn.total_amount || 0);
        catMap[txn.category_id].count += 1;
      }
    });

    return Object.values(catMap)
      .map((c) => {
        const meta = CATEGORY_META[c.category.name] || CATEGORY_META['Other'];
        const percentage = totalSpend > 0 ? (c.total / totalSpend) * 100 : 0;
        return {
          ...c,
          color: meta.color,
          bg: meta.bg,
          icon: meta.icon,
          percentage,
        };
      })
      .sort((a, b) => {
        // Active categories (>0) sorted descending, then $0 categories alphabetically
        if (a.total > 0 && b.total > 0) return b.total - a.total;
        if (a.total > 0 && b.total === 0) return -1;
        if (a.total === 0 && b.total > 0) return 1;
        return a.category.name.localeCompare(b.category.name);
      });
  }, [categories, monthlyTxns, totalSpend]);

  // Budget vs Actual calculation
  const budgetData = useMemo(() => {
    const budgetMap = new Map(categoryBudgets.map((b) => [b.category_id, Number(b.budget_amount || 0)]));
    
    let totalBudget = 0;
    const items = categoryData.map((item) => {
      const budget = budgetMap.get(item.category.id) || 0;
      totalBudget += budget;
      const spent = item.total;
      const progress = budget > 0 ? (spent / budget) * 100 : 0;
      const isOver = spent > budget && budget > 0;
      const diff = budget - spent;

      return {
        ...item,
        budget,
        spent,
        progress: Math.min(progress, 100),
        rawProgress: progress,
        isOver,
        diff,
      };
    });

    // Sort: categories with budget > 0 first, then by spent descending
    items.sort((a, b) => {
      if (a.budget > 0 && b.budget === 0) return -1;
      if (a.budget === 0 && b.budget > 0) return 1;
      return b.spent - a.spent;
    });

    const netVariance = totalBudget - totalSpend;
    return { items, totalBudget, netVariance };
  }, [categoryData, categoryBudgets, totalSpend]);

  // Household split calculation
  const splitData = useMemo(() => {
    const userMap: Record<string, { user: User; paid: number; owed: number; count: number }> = {};
    users.forEach((u) => {
      userMap[u.id] = { user: u, paid: 0, owed: 0, count: 0 };
    });

    monthlyTxns.forEach((t) => {
      if (userMap[t.paid_by]) {
        userMap[t.paid_by].paid += Number(t.total_amount || 0);
        userMap[t.paid_by].count += 1;
      }
      const owed = Number(t.owed_amount || 0);
      const otherUser = users.find((u) => u.id !== t.paid_by);
      if (otherUser && userMap[otherUser.id]) {
        userMap[otherUser.id].owed += owed;
      }
    });

    return Object.values(userMap);
  }, [users, monthlyTxns]);

  // SVG Donut Path calculations (only active categories with total > 0)
  const donutSlices = useMemo(() => {
    const activeCategories = categoryData.filter((c) => c.total > 0);
    if (totalSpend === 0 || activeCategories.length === 0) return [];
    const size = 190;
    const center = size / 2;
    const radius = 78;
    const innerRadius = 54;

    let cumulativeAngle = -Math.PI / 2;
    return activeCategories.map((item) => {
      const angle = (item.total / totalSpend) * 2 * Math.PI;
      const startAngle = cumulativeAngle;
      const endAngle = cumulativeAngle + angle;
      cumulativeAngle = endAngle;

      const x1 = center + radius * Math.cos(startAngle);
      const y1 = center + radius * Math.sin(startAngle);
      const x2 = center + radius * Math.cos(endAngle);
      const y2 = center + radius * Math.sin(endAngle);

      const ix1 = center + innerRadius * Math.cos(startAngle);
      const iy1 = center + innerRadius * Math.sin(startAngle);
      const ix2 = center + innerRadius * Math.cos(endAngle);
      const iy2 = center + innerRadius * Math.sin(endAngle);

      const largeArc = angle > Math.PI ? 1 : 0;

      const pathData = [
        `M ${x1} ${y1}`,
        `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
        `L ${ix2} ${iy2}`,
        `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix1} ${iy1}`,
        'Z',
      ].join(' ');

      return {
        id: item.category.id,
        name: item.category.name,
        color: item.color,
        path: pathData,
        percentage: item.percentage,
        total: item.total,
      };
    });
  }, [categoryData, totalSpend]);

  const isDesktop = width >= 640;

  return (
    <View className="bg-white rounded-3xl p-6 md:p-8 border border-stone-200/80 shadow-xs mb-6">
      {/* Chart Header & Mode Selector */}
      <View className="flex-col xl:flex-row xl:items-center justify-between gap-3 mb-6">
        <View>
          <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
            Monthly Expenses Analytics
          </Text>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-3xl font-black text-slate-900 tracking-tight">
              {isPrivate ? '••••••••' : formatCurrency(totalSpend, 2)}
            </Text>
            <Text className="text-xs font-semibold text-slate-400">
              CAD
            </Text>
          </View>
        </View>

        {/* View Mode Pills - Single Row Responsive Segmented Control */}
        <View className="w-full sm:w-auto flex-row items-center bg-stone-100 p-1 rounded-2xl sm:rounded-full border border-stone-200/60 self-start xl:self-auto gap-1">
          <AppPressable
            onPress={() => setViewMode('category')}
            className={`flex-1 sm:flex-initial px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all ${
              viewMode === 'category' ? 'bg-white shadow-xs' : 'hover:bg-stone-200/40'
            }`}
          >
            <Ionicons
              name="pie-chart"
              size={13}
              color={viewMode === 'category' ? '#0F172A' : '#64748B'}
            />
            <Text
              numberOfLines={1}
              className={`text-[11px] sm:text-xs font-bold ${
                viewMode === 'category' ? 'text-slate-900' : 'text-slate-500'
              }`}
            >
              Categories
            </Text>
          </AppPressable>

          <AppPressable
            onPress={() => setViewMode('budget')}
            className={`flex-1 sm:flex-initial px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full flex-row items-center justify-center gap-1.5 transition-all ${
              viewMode === 'budget' ? 'bg-white shadow-xs' : 'hover:bg-stone-200/40'
            }`}
          >
            <Ionicons
              name="stats-chart"
              size={13}
              color={viewMode === 'budget' ? '#0F172A' : '#64748B'}
            />
            <Text
              numberOfLines={1}
              className={`text-[11px] sm:text-xs font-bold ${
                viewMode === 'budget' ? 'text-slate-900' : 'text-slate-500'
              }`}
            >
              Budget Tracking
            </Text>
          </AppPressable>

          <AppPressable
            onPress={() => setViewMode('split')}
            className={`flex-1 sm:flex-initial px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full flex-row items-center justify-center gap-1.5 transition-all ${
              viewMode === 'split' ? 'bg-white shadow-xs' : 'hover:bg-stone-200/40'
            }`}
          >
            <Ionicons
              name="people"
              size={13}
              color={viewMode === 'split' ? '#0F172A' : '#64748B'}
            />
            <Text
              numberOfLines={1}
              className={`text-[11px] sm:text-xs font-bold ${
                viewMode === 'split' ? 'text-slate-900' : 'text-slate-500'
              }`}
            >
              Household Split
            </Text>
          </AppPressable>
        </View>
      </View>

      {/* Loading Spinner */}
      {isLoading ? (
        <View className="py-16 items-center justify-center">
          <ActivityIndicator size="large" color="#059669" className="mb-3" />
          <Text className="text-xs font-semibold text-slate-400">Loading analytics...</Text>
        </View>
      ) : (
        <>
          {/* ================= VIEW 1: CATEGORIES DONUT & ALL 19 CARDS ================= */}
          {viewMode === 'category' && (
            <View className="flex-col lg:flex-row items-center lg:items-start gap-8">
              {/* Donut Chart Visual */}
              <View className="relative items-center justify-center w-[190px] h-[190px] flex-shrink-0">
                {totalSpend > 0 ? (
                  <Svg width={190} height={190} viewBox="0 0 190 190">
                    {donutSlices.map((slice) => {
                      const isHovered = hoveredCategory === slice.id;
                      return (
                        <Path
                          key={slice.id}
                          testID={`donut-slice-${slice.id}`}
                          d={slice.path}
                          fill={slice.color}
                          opacity={hoveredCategory ? (isHovered ? 1 : 0.4) : 1}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                          {...(Platform.OS === 'web'
                            ? {
                                onMouseEnter: () => setHoveredCategory(slice.id),
                                onMouseLeave: () => setHoveredCategory(null),
                              }
                            : {})}
                        />
                      );
                    })}
                  </Svg>
                ) : (
                  <View className="w-[190px] h-[190px] rounded-full border-8 border-stone-100 items-center justify-center">
                    <Text className="text-xs font-bold text-slate-400">No Spend</Text>
                  </View>
                )}

                {/* Donut Center Label */}
                <View className="absolute items-center justify-center pointer-events-none">
                  {hoveredCategory ? (
                    (() => {
                      const item = categoryData.find((c) => c.category.id === hoveredCategory);
                      if (!item) return null;
                      return (
                        <>
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {item.category.name}
                          </Text>
                          <Text className="text-base font-black text-slate-900">
                            {isPrivate ? '••••' : formatCurrency(item.total, 0)}
                          </Text>
                          <Text className="text-[10px] font-bold" style={{ color: item.color }}>
                            {item.percentage.toFixed(1)}%
                          </Text>
                        </>
                      );
                    })()
                  ) : (
                    <>
                      <Text className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                        TOTAL
                      </Text>
                      <Text className="text-lg font-black text-slate-900">
                        {isPrivate ? '••••' : formatCurrency(totalSpend, 0)}
                      </Text>
                    </>
                  )}
                </View>
              </View>

              {/* All 19 Category Badges in Responsive Grid */}
              <View className={`flex-1 w-full ${isDesktop ? 'flex-row flex-wrap gap-2.5' : 'flex-col gap-2'}`}>
                {categoryData.map((item) => {
                  const isHovered = hoveredCategory === item.category.id;
                  const hasSpend = item.total > 0;

                  return (
                    <AppPressable
                      key={item.category.id}
                      testID={`category-card-${item.category.id}`}
                      onPress={() => router.navigate(`/transactions?filterCategory=${item.category.id}&ts=${Date.now()}`)}
                      className={`flex-row items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
                        isHovered
                          ? 'bg-stone-50 border-stone-300 shadow-xs'
                          : hasSpend
                          ? 'bg-white border-stone-100 hover:border-slate-300 hover:bg-stone-50/60'
                          : 'bg-stone-50/50 border-stone-100 opacity-60 hover:opacity-100'
                      }`}
                      style={{
                        width: isDesktop ? ('48.5%' as any) : undefined,
                      }}
                      {...(Platform.OS === 'web'
                        ? {
                            onMouseEnter: () => hasSpend && setHoveredCategory(item.category.id),
                            onMouseLeave: () => setHoveredCategory(null),
                          }
                        : {})}
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        <View
                          className="w-8 h-8 rounded-xl items-center justify-center shadow-2xs flex-shrink-0"
                          style={{ backgroundColor: hasSpend ? item.bg : '#F1F5F9' }}
                        >
                          <Ionicons
                            name={item.icon as any}
                            size={15}
                            color={hasSpend ? item.color : '#94A3B8'}
                          />
                        </View>
                        <View className="flex-1 truncate">
                          <Text className="text-xs font-bold text-slate-900 truncate">
                            {item.category.name}
                          </Text>
                        </View>
                      </View>

                      <View className="items-end pl-2 flex-shrink-0">
                        <Text className="text-xs font-bold text-slate-900">
                          {isPrivate ? '••••' : formatCurrency(item.total, 2)}
                        </Text>
                        <Text className="text-[10px] font-bold text-slate-500">
                          {item.percentage.toFixed(1)}%
                        </Text>
                      </View>
                    </AppPressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* ================= VIEW 2: BUDGET VS ACTUAL TRACKING ================= */}
          {viewMode === 'budget' && (
            <View className="w-full gap-4">
              {/* Summary Cards */}
              <View className="flex-col sm:flex-row gap-2.5 mb-2 w-full">
                <View className="flex-1 bg-stone-50 p-3.5 rounded-2xl border border-stone-100">
                  <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Total Budget
                  </Text>
                  <Text className="text-lg font-black text-slate-900 mt-0.5">
                    {isPrivate ? '••••' : formatCurrency(budgetData.totalBudget, 2)}
                  </Text>
                </View>

                <View className="flex-1 bg-stone-50 p-3.5 rounded-2xl border border-stone-100">
                  <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Actual Spent
                  </Text>
                  <Text className="text-lg font-black text-slate-900 mt-0.5">
                    {isPrivate ? '••••' : formatCurrency(totalSpend, 2)}
                  </Text>
                </View>

                <View className={`flex-1 p-3.5 rounded-2xl border ${
                  budgetData.netVariance >= 0 
                    ? 'bg-emerald-50/70 border-emerald-200' 
                    : 'bg-rose-50/70 border-rose-200'
                }`}>
                  <Text className={`text-[10px] font-bold uppercase tracking-wider ${
                    budgetData.netVariance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}>
                    {budgetData.netVariance >= 0 ? 'Remaining Budget' : 'Over Budget'}
                  </Text>
                  <Text className={`text-lg font-black mt-0.5 ${
                    budgetData.netVariance >= 0 ? 'text-emerald-800' : 'text-rose-800'
                  }`}>
                    {isPrivate ? '••••' : formatCurrency(Math.abs(budgetData.netVariance), 2)}
                  </Text>
                </View>
              </View>

              {/* Category Budget Progress Bars in Responsive Grid */}
              <View className={`w-full ${isDesktop ? 'flex-row flex-wrap gap-3' : 'flex-col gap-2.5'} pt-2`}>
                {budgetData.items.map((item) => {
                  const hasBudget = item.budget > 0;
                  return (
                    <AppPressable
                      key={item.category.id}
                      testID={`budget-card-${item.category.id}`}
                      onPress={() => router.navigate(`/transactions?filterCategory=${item.category.id}&ts=${Date.now()}`)}
                      className="p-3.5 rounded-2xl bg-white border border-stone-100 hover:border-slate-300 hover:bg-stone-50/60 transition-all cursor-pointer gap-2"
                      style={{
                        width: isDesktop ? ('48.5%' as any) : undefined,
                      }}
                    >
                      {/* Header */}
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-2 flex-1 pr-2">
                          <View
                            className="w-7 h-7 rounded-xl items-center justify-center shadow-2xs flex-shrink-0"
                            style={{ backgroundColor: item.bg }}
                          >
                            <Ionicons name={item.icon as any} size={14} color={item.color} />
                          </View>
                          <Text className="text-xs font-bold text-slate-900 truncate">
                            {item.category.name}
                          </Text>
                        </View>

                        {/* Status Badge */}
                        {hasBudget ? (
                          <View className={`px-2 py-0.5 rounded-full border flex-shrink-0 ${
                            item.isOver 
                              ? 'bg-rose-50 border-rose-200' 
                              : 'bg-emerald-50 border-emerald-200'
                          }`}>
                            <Text className={`text-[10px] font-bold ${
                              item.isOver ? 'text-rose-700' : 'text-emerald-700'
                            }`}>
                              {item.isOver 
                                ? `+$${formatInt(Math.abs(item.diff))} over` 
                                : `$${formatInt(item.diff)} left`}
                            </Text>
                          </View>
                        ) : (
                          <Text className="text-[10px] text-slate-400 font-medium flex-shrink-0">No budget set</Text>
                        )}
                      </View>

                      {/* Amounts */}
                      <View className="flex-row justify-between items-baseline pt-1">
                        <Text className="text-xs font-bold text-slate-900">
                          {isPrivate ? '••••' : formatCurrency(item.spent, 2)}
                        </Text>
                        <Text className="text-[11px] font-medium text-slate-400">
                          {hasBudget ? `Budget: $${formatInt(item.budget)}` : 'Flexible'}
                        </Text>
                      </View>

                      {/* Progress Bar */}
                      {hasBudget && (
                        <View className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                          <View
                            className={`h-full rounded-full ${
                              item.isOver ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </View>
                      )}
                    </AppPressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* ================= VIEW 3: HOUSEHOLD SPLIT BREAKDOWN ================= */}
          {viewMode === 'split' && (
            <View className="w-full gap-4">
              <Text className="text-xs font-bold text-slate-500 mb-1">
                Who Paid What This Month ({format(selectedDate, 'MMM yyyy')})
              </Text>

              {/* Split Ratio Bar */}
              <View className="w-full h-4 bg-stone-100 rounded-full flex-row overflow-hidden border border-stone-200">
                {splitData.map((userStat) => {
                  const pct = totalSpend > 0 ? (userStat.paid / totalSpend) * 100 : 50;
                  const isRachel = userStat.user.name.toLowerCase().includes('rachel');
                  const color = isRachel ? 'bg-amber-500' : 'bg-blue-600';
                  return (
                    <View
                      key={userStat.user.id}
                      className={`h-full ${color}`}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
              </View>

              {/* User Paid Cards */}
              <View className="flex-col sm:flex-row gap-3 pt-2 w-full">
                {splitData.map((userStat) => {
                  const pct = totalSpend > 0 ? (userStat.paid / totalSpend) * 100 : 0;
                  const isRachel = userStat.user.name.toLowerCase().includes('rachel');

                  return (
                    <View key={userStat.user.id} className="flex-1 w-full">
                      <AppPressable
                        testID={`split-card-${userStat.user.id}`}
                        onPress={() => router.navigate(`/transactions?filterUser=${userStat.user.id}&ts=${Date.now()}`)}
                        className="bg-stone-50 hover:bg-stone-100/80 rounded-2xl p-4 border border-stone-100 hover:border-slate-300 transition-all cursor-pointer"
                      >
                        <View className="flex-row items-center justify-between mb-2">
                          <View className="flex-row items-center gap-2">
                            <View
                              className={`w-3 h-3 rounded-full ${
                                isRachel ? 'bg-amber-500' : 'bg-blue-600'
                              }`}
                            />
                            <Text className="text-sm font-bold text-slate-900">
                              {userStat.user.name}
                            </Text>
                          </View>
                          <View className="bg-white px-2 py-0.5 rounded-full border border-stone-200">
                            <Text className="text-[10px] font-bold text-slate-700">
                              {pct.toFixed(1)}% of total
                            </Text>
                          </View>
                        </View>

                        <Text className="text-2xl font-black text-slate-900 mb-1">
                          {isPrivate ? '••••••••' : formatCurrency(userStat.paid, 2)}
                        </Text>
                        <Text className="text-[11px] text-slate-400">
                          Paid for {userStat.count} shared transactions • Click to view
                        </Text>
                      </AppPressable>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}
