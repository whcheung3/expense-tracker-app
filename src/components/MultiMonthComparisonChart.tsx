import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { AppPressable } from './AppPressable';
import { format, subMonths, isSameMonth } from 'date-fns';
import { Category } from '../lib/types';
import { api } from '../lib/api';
import { CATEGORY_META } from '../lib/constants';
import { parseLocalDate, formatMonthKey } from '../lib/date-utils';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, formatMoney, formatInt } from '../lib/format';

interface MultiMonthComparisonChartProps {
  selectedDate: Date;
  categories: Category[];
  isPrivate?: boolean;
  onSelectMonth?: (date: Date) => void;
}

interface MonthlyStat {
  monthKey: string;
  date: Date;
  label: string;
  total: number;
  categoryTotals: Record<string, number>;
}

export function MultiMonthComparisonChart({
  selectedDate,
  categories,
  isPrivate = false,
  onSelectMonth,
}: MultiMonthComparisonChartProps) {
  const [activeTab, setActiveTab] = useState<'trend' | 'categories'>('trend');
  const [historyData, setHistoryData] = useState<MonthlyStat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);



  // Fetch 6 trailing months leading up to selectedDate
  useEffect(() => {
    let isMounted = true;
    const fetchHistory = async () => {
      setIsLoading(true);
      try {
        const year = selectedDate.getFullYear();
        const month = selectedDate.getMonth() + 1;
        const txns = await api.getMultiMonthSummary(year, month, 6);

        if (!isMounted) return;

        // Group into 6 months (Full 4-digit year format, e.g. "Feb 2026")
        const monthStats: MonthlyStat[] = [];
        for (let i = 5; i >= 0; i--) {
          const targetD = subMonths(selectedDate, i);
          const y = targetD.getFullYear();
          const m = targetD.getMonth() + 1;
          const key = formatMonthKey(y, m);
          
          monthStats.push({
            monthKey: key,
            date: new Date(y, m - 1, 1, 12, 0, 0),
            label: format(targetD, 'MMM yyyy'),
            total: 0,
            categoryTotals: {},
          });
        }

        // Aggregate transactions
        txns.forEach((t) => {
          if (t.item && t.item.startsWith('Settle Up')) return;
          const tDate = parseLocalDate(t.date);
          const tKey = formatMonthKey(tDate.getFullYear(), tDate.getMonth() + 1);
          const stat = monthStats.find((s) => s.monthKey === tKey);
          if (stat) {
            const amt = Number(t.total_amount || 0);
            stat.total += amt;
            stat.categoryTotals[t.category_id] = (stat.categoryTotals[t.category_id] || 0) + amt;
          }
        });

        setHistoryData(monthStats);
      } catch (err) {
        console.error('Failed to fetch multi-month summary:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchHistory();
    return () => {
      isMounted = false;
    };
  }, [selectedDate]);

  // Calculations for insights and benchmark line
  const { maxSpend, avgSpend, currentMonthSpend, prevMonthSpend, momDiff, momPct, vsAvgDiff, vsAvgPct } = useMemo(() => {
    if (historyData.length === 0) {
      return { maxSpend: 100, avgSpend: 0, currentMonthSpend: 0, prevMonthSpend: 0, momDiff: 0, momPct: 0, vsAvgDiff: 0, vsAvgPct: 0 };
    }

    const currentStat = historyData[historyData.length - 1];
    const prevStat = historyData.length >= 2 ? historyData[historyData.length - 2] : null;

    const currentSpend = currentStat?.total || 0;
    const prevSpend = prevStat?.total || 0;

    const totals = historyData.map((d) => d.total);
    const max = Math.max(...totals, 500);
    const avg = totals.reduce((sum, v) => sum + v, 0) / historyData.length;

    const diffMom = prevSpend > 0 ? currentSpend - prevSpend : 0;
    const pctMom = prevSpend > 0 ? (diffMom / prevSpend) * 100 : 0;

    const diffAvg = avg > 0 ? currentSpend - avg : 0;
    const pctAvg = avg > 0 ? (diffAvg / avg) * 100 : 0;

    return {
      maxSpend: max,
      avgSpend: avg,
      currentMonthSpend: currentSpend,
      prevMonthSpend: prevSpend,
      momDiff: diffMom,
      momPct: pctMom,
      vsAvgDiff: diffAvg,
      vsAvgPct: pctAvg,
    };
  }, [historyData]);

  // Category comparison table data
  const categoryComparisons = useMemo(() => {
    if (historyData.length === 0) return [];
    const currentStat = historyData[historyData.length - 1];

    return categories.map((cat) => {
      const currentSpend = currentStat?.categoryTotals[cat.id] || 0;
      const historyTotals = historyData.map((h) => h.categoryTotals[cat.id] || 0);
      const avg = historyTotals.reduce((sum, v) => sum + v, 0) / historyData.length;
      const diff = currentSpend - avg;
      const meta = CATEGORY_META[cat.name] || CATEGORY_META['Other'];

      return {
        category: cat,
        currentSpend,
        avgSpend: avg,
        diff,
        color: meta.color,
        bg: meta.bg,
        icon: meta.icon,
      };
    }).filter((c) => c.currentSpend > 0 || c.avgSpend > 0)
      .sort((a, b) => b.currentSpend - a.currentSpend);
  }, [categories, historyData]);

  return (
    <View className="bg-white rounded-3xl p-6 md:p-8 border border-stone-200/80 shadow-xs mb-6">
      <View className="flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <View>
          <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
            Historical 6-Month Comparison
          </Text>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-2xl font-black text-slate-900 tracking-tight">
              {isPrivate ? '••••••••' : formatCurrency(currentMonthSpend, 2)}
            </Text>
            <Text className="text-xs font-semibold text-slate-400">
              {format(selectedDate, 'MMM yyyy')} • 6M Avg ${formatInt(avgSpend)}/mo
            </Text>
          </View>
        </View>

        <View className="flex-row bg-stone-100 p-1 rounded-full border border-stone-200/50 self-start sm:self-auto">
          <AppPressable
            onPress={() => setActiveTab('trend')}
            className={`px-3.5 py-1.5 rounded-full flex-row items-center gap-1.5 transition-all ${
              activeTab === 'trend' ? 'bg-white shadow-xs' : ''
            }`}
          >
            <Ionicons
              name="bar-chart"
              size={13}
              color={activeTab === 'trend' ? '#0F172A' : '#64748B'}
            />
            <Text
              className={`text-xs font-bold ${
                activeTab === 'trend' ? 'text-slate-900' : 'text-slate-500'
              }`}
            >
              6-Month Trend
            </Text>
          </AppPressable>

          <AppPressable
            onPress={() => setActiveTab('categories')}
            className={`px-3.5 py-1.5 rounded-full flex-row items-center gap-1.5 transition-all ${
              activeTab === 'categories' ? 'bg-white shadow-xs' : ''
            }`}
          >
            <Ionicons
              name="list"
              size={13}
              color={activeTab === 'categories' ? '#0F172A' : '#64748B'}
            />
            <Text
              className={`text-xs font-bold ${
                activeTab === 'categories' ? 'text-slate-900' : 'text-slate-500'
              }`}
            >
              Category Shifts
            </Text>
          </AppPressable>
        </View>
      </View>

      {isLoading ? (
        <View className="py-16 items-center justify-center">
          <ActivityIndicator size="large" color="#059669" className="mb-3" />
          <Text className="text-xs font-semibold text-slate-400">Loading multi-month comparison...</Text>
        </View>
      ) : (
        <>
          {activeTab === 'trend' && (
            <View className="w-full gap-5">
              <View className="flex-row flex-wrap gap-2.5 mb-1">
                {prevMonthSpend > 0 && (
                  <View className={`px-3 py-1.5 rounded-xl border flex-row items-center gap-1.5 ${
                    momDiff <= 0 ? 'bg-emerald-50/80 border-emerald-200' : 'bg-rose-50/80 border-rose-200'
                  }`}>
                    <Ionicons 
                      name={momDiff <= 0 ? "arrow-down" : "arrow-up"} 
                      size={13} 
                      color={momDiff <= 0 ? '#059669' : '#E11D48'} 
                    />
                    <Text className={`text-xs font-bold ${momDiff <= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>
                      {Math.abs(momPct).toFixed(1)}% ({momDiff <= 0 ? '-' : '+'}${formatInt(Math.abs(momDiff))}) vs previous month
                    </Text>
                  </View>
                )}

                <View className={`px-3 py-1.5 rounded-xl border flex-row items-center gap-1.5 ${
                  vsAvgDiff <= 0 ? 'bg-blue-50/80 border-blue-200' : 'bg-amber-50/80 border-amber-200'
                }`}>
                  <Ionicons 
                    name={vsAvgDiff <= 0 ? "checkmark-circle" : "alert-circle"} 
                    size={13} 
                    color={vsAvgDiff <= 0 ? '#2563EB' : '#D97706'} 
                  />
                  <Text className={`text-xs font-bold ${vsAvgDiff <= 0 ? 'text-blue-800' : 'text-amber-800'}`}>
                    {Math.abs(vsAvgPct).toFixed(1)}% {vsAvgDiff <= 0 ? 'below' : 'above'} 6M average
                  </Text>
                </View>
              </View>

              <View className="relative h-56 w-full pt-12 pb-4 border-b border-stone-100 flex-row items-end gap-1.5 sm:gap-3 px-1">
                {avgSpend > 0 && maxSpend > 0 && (
                  <View
                    className="absolute left-0 right-0 border-b border-dashed border-slate-300 z-10 pointer-events-none"
                    style={{
                      bottom: 16 + (avgSpend / maxSpend) * 160,
                    }}
                  >
                    <View className="absolute right-0 -top-4 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                      <Text className="text-[9px] font-bold text-slate-500">
                        Avg: ${formatInt(avgSpend)}
                      </Text>
                    </View>
                  </View>
                )}

                {historyData.map((item) => {
                  const isCurrent = isSameMonth(item.date, selectedDate);
                  const barHeight = maxSpend > 0 ? Math.max(12, (item.total / maxSpend) * 160) : 12;

                  return (
                    <AppPressable
                      key={item.monthKey}
                      testID={`month-bar-${item.monthKey}`}
                      onPress={() => onSelectMonth?.(item.date)}
                      className="flex-1 items-center justify-end h-full group cursor-pointer"
                    >
                      {/* Bar Value Tooltip */}
                      <View className={`mb-1 px-1.5 py-0.5 rounded transition-all ${
                        isCurrent ? 'bg-slate-900 shadow-2xs' : 'bg-transparent'
                      }`}>
                        <Text className={`text-[10px] font-bold ${
                          isCurrent ? 'text-white' : 'text-slate-500'
                        }`} numberOfLines={1}>
                          {isPrivate ? '••••' : `$${formatMoney(item.total / 1000, 1)}k`}
                        </Text>
                      </View>

                      {/* Bar Pillar */}
                      <View
                        className={`w-full max-w-[38px] rounded-t-xl transition-all duration-300 ${
                          isCurrent 
                            ? 'bg-slate-900 shadow-xs' 
                            : 'bg-stone-200 hover:bg-stone-300'
                        }`}
                        style={{ height: barHeight }}
                      />

                      {/* Month Label */}
                      <View className="mt-2 items-center">
                        <Text className={`text-[11px] font-bold ${
                          isCurrent ? 'text-slate-900 font-extrabold' : 'text-slate-400'
                        }`} numberOfLines={1}>
                          {item.label}
                        </Text>
                      </View>
                    </AppPressable>
                  );
                })}
              </View>

              {/* Bottom Quick Footnote */}
              <View className="flex-col sm:flex-row justify-between items-start sm:items-center text-xs text-slate-400 pt-2 gap-1">
                <Text className="text-[11px] text-slate-400 font-medium">
                  💡 Tap any month bar to view its breakdown
                </Text>
                <Text className="text-[11px] text-slate-500 font-semibold">
                  6M Avg: ${formatInt(avgSpend)} • Peak: ${formatInt(maxSpend)}
                </Text>
              </View>
            </View>
          )}

          {activeTab === 'categories' && (
            <View className="w-full gap-3 pt-2">
              <View className="flex-row justify-between items-center pb-2 border-b border-stone-100 text-xs text-slate-400 font-bold">
                <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider flex-1">Category</Text>
                <View className="flex-row items-center gap-2 sm:gap-6 flex-shrink-0">
                  <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider w-14 sm:w-20 text-right">Current</Text>
                  <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider w-14 sm:w-20 text-right">6M Avg</Text>
                  <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider w-16 sm:w-24 text-right">Shift</Text>
                </View>
              </View>

              {categoryComparisons.map((item) => {
                const isAbove = item.diff > 0;
                return (
                  <View
                    key={item.category.id}
                    testID={`category-shift-${item.category.id}`}
                    className="flex-row items-center justify-between py-2.5 px-3 rounded-2xl hover:bg-stone-50 transition-all border border-stone-100/60"
                  >
                    <View className="flex-row items-center gap-2 sm:gap-2.5 flex-1 pr-2">
                      <View
                        className="w-7 h-7 rounded-xl items-center justify-center shadow-2xs flex-shrink-0"
                        style={{ backgroundColor: item.bg }}
                      >
                        <Ionicons name={item.icon as any} size={14} color={item.color} />
                      </View>
                      <Text className="text-xs font-bold text-slate-900 truncate" numberOfLines={1}>
                        {item.category.name}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-2 sm:gap-6 flex-shrink-0">
                      <Text className="text-xs font-bold text-slate-900 w-14 sm:w-20 text-right" numberOfLines={1}>
                        {isPrivate ? '••••' : `$${formatInt(item.currentSpend)}`}
                      </Text>
                      <Text className="text-xs font-medium text-slate-400 w-14 sm:w-20 text-right" numberOfLines={1}>
                        {isPrivate ? '••••' : `$${formatInt(item.avgSpend)}`}
                      </Text>
                      <View className="w-16 sm:w-24 items-end flex-shrink-0">
                        <View className={`px-1.5 sm:px-2 py-0.5 rounded-full border ${
                          isAbove ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'
                        }`}>
                          <Text className={`text-[9px] sm:text-[10px] font-bold ${
                            isAbove ? 'text-rose-700' : 'text-emerald-700'
                          }`} numberOfLines={1}>
                            {isAbove ? `+$${formatInt(item.diff)} ▲` : `-$${formatInt(Math.abs(item.diff))} ▼`}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}
