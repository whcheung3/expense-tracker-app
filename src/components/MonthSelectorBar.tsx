import React, { useMemo, useRef } from 'react';
import { View, Text, ScrollView, Platform } from 'react-native';
import { AppPressable } from './AppPressable';

import { useAppStore } from '../lib/app-store';

interface MonthSelectorBarProps {
  selectedDate: Date;
  onSelectMonth: (date: Date) => void;
  startYear?: number;
  startMonth?: number; // 1-12 (August = 8)
  endYear?: number;
  endMonth?: number;   // 1-12
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function MonthSelectorBar({
  selectedDate,
  onSelectMonth,
  startYear: propStartYear,
  startMonth: propStartMonth,
  endYear: propEndYear,
  endMonth: propEndMonth,
}: MonthSelectorBarProps) {
  const { dateBounds } = useAppStore();
  const now = new Date();
  const startYear = propStartYear ?? dateBounds?.startYear ?? 2021;
  const startMonth = propStartMonth ?? dateBounds?.startMonth ?? 8;
  const endYear = propEndYear ?? dateBounds?.endYear ?? now.getFullYear();
  const endMonth = propEndMonth ?? dateBounds?.endMonth ?? (now.getMonth() + 1);

  const currentYear = selectedDate.getFullYear();
  const currentMonthIdx = selectedDate.getMonth(); // 0-11

  // Drag-to-scroll refs for Year row (Web)
  const yearScrollRef = useRef<HTMLDivElement>(null);
  const yearDragging = useRef(false);
  const yearStartX = useRef(0);
  const yearScrollLeft = useRef(0);
  const yearHasMoved = useRef(false);

  // Drag-to-scroll refs for Month row (Web)
  const monthScrollRef = useRef<HTMLDivElement>(null);
  const monthDragging = useRef(false);
  const monthStartX = useRef(0);
  const monthScrollLeft = useRef(0);
  const monthHasMoved = useRef(false);

  // Native ScrollView refs
  const yearScrollViewRef = useRef<ScrollView>(null);
  const monthScrollViewRef = useRef<ScrollView>(null);

  // Generate list of available years [2021, 2022, ..., 2026]
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = startYear; y <= endYear; y++) {
      list.push(y);
    }
    return list;
  }, [startYear, endYear]);

  // Handle year selection
  const handleSelectYear = (year: number) => {
    if (yearHasMoved.current) return;
    let targetMonth = currentMonthIdx;

    // Clamp if out of bounds for the selected year
    if (year === startYear && targetMonth < startMonth - 1) {
      targetMonth = startMonth - 1;
    } else if (year === endYear && targetMonth > endMonth - 1) {
      targetMonth = endMonth - 1;
    }

    onSelectMonth(new Date(year, targetMonth, 1, 12, 0, 0));
  };

  // Handle month selection
  const handleSelectMonth = (monthIdx: number) => {
    if (monthHasMoved.current) return;
    onSelectMonth(new Date(currentYear, monthIdx, 1, 12, 0, 0));
  };

  // Check if a specific month in currentYear is within range
  const isMonthEnabled = (monthIdx: number) => {
    if (currentYear === startYear && monthIdx < startMonth - 1) return false;
    if (currentYear === endYear && monthIdx > endMonth - 1) return false;
    return true;
  };

  // Drag handlers for Year container (Web)
  const onYearMouseDown = (e: React.MouseEvent) => {
    if (!yearScrollRef.current) return;
    yearDragging.current = true;
    yearHasMoved.current = false;
    yearStartX.current = e.pageX - yearScrollRef.current.offsetLeft;
    yearScrollLeft.current = yearScrollRef.current.scrollLeft;
  };

  const onYearMouseMove = (e: React.MouseEvent) => {
    if (!yearDragging.current || !yearScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - yearScrollRef.current.offsetLeft;
    const walk = (x - yearStartX.current) * 1.5;
    if (Math.abs(walk) > 4) {
      yearHasMoved.current = true;
    }
    yearScrollRef.current.scrollLeft = yearScrollLeft.current - walk;
  };

  const onYearMouseUp = () => {
    yearDragging.current = false;
  };

  // Drag handlers for Month container (Web)
  const onMonthMouseDown = (e: React.MouseEvent) => {
    if (!monthScrollRef.current) return;
    monthDragging.current = true;
    monthHasMoved.current = false;
    monthStartX.current = e.pageX - monthScrollRef.current.offsetLeft;
    monthScrollLeft.current = monthScrollRef.current.scrollLeft;
  };

  const onMonthMouseMove = (e: React.MouseEvent) => {
    if (!monthDragging.current || !monthScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - monthScrollRef.current.offsetLeft;
    const walk = (x - monthStartX.current) * 1.5;
    if (Math.abs(walk) > 4) {
      monthHasMoved.current = true;
    }
    monthScrollRef.current.scrollLeft = monthScrollLeft.current - walk;
  };

  const onMonthMouseUp = () => {
    monthDragging.current = false;
  };

  // Auto-scroll active year and active month into center view on mount and on date change
  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const activeYearEl = document.querySelector('[data-selected-year="true"]') as HTMLElement | null;
        if (activeYearEl && activeYearEl.parentElement) {
          const container = activeYearEl.parentElement;
          const target = activeYearEl.offsetLeft - (container.clientWidth / 2) + (activeYearEl.clientWidth / 2);
          container.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
        }
        const activeMonthEl = document.querySelector('[data-selected-month="true"]') as HTMLElement | null;
        if (activeMonthEl && activeMonthEl.parentElement) {
          const container = activeMonthEl.parentElement;
          const target = activeMonthEl.offsetLeft - (container.clientWidth / 2) + (activeMonthEl.clientWidth / 2);
          container.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
        }
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [currentYear, currentMonthIdx]);

  if (Platform.OS === 'web') {
    return (
      <View className="bg-white rounded-3xl p-3.5 md:p-4 border border-stone-200/80 shadow-2xs mb-6 gap-2.5">
        {/* ================= TOP ROW: YEARS ================= */}
        <View className="flex-row items-center justify-between pb-2 border-b border-stone-100">
          <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pl-1 mr-2">
            Year
          </Text>

          {/* Year Pills with Drag-to-Scroll and Hidden Scrollbars */}
          <div
            ref={yearScrollRef}
            onMouseDown={onYearMouseDown}
            onMouseMove={onYearMouseMove}
            onMouseUp={onYearMouseUp}
            onMouseLeave={onYearMouseUp}
            style={{
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}
            className="flex flex-row items-center gap-1.5 overflow-x-auto py-0.5 select-none [&::-webkit-scrollbar]:hidden cursor-grab active:cursor-grabbing"
          >
            {years.map((y) => {
              const isSelected = y === currentYear;
              return (
                <div
                  key={y}
                  data-selected-year={isSelected ? 'true' : 'false'}
                  className="shrink-0"
                >
                  <AppPressable
                    testID={`year-pill-${y}`}
                    onPress={() => handleSelectYear(y)}
                    className={`px-3 py-1 rounded-xl transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 shadow-xs'
                        : 'bg-stone-50 hover:bg-stone-100 border border-stone-200/70'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {y}
                    </Text>
                  </AppPressable>
                </div>
              );
            })}
          </div>
        </View>

        {/* ================= BOTTOM ROW: MONTHS (ONE SINGLE ROW) ================= */}
        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pl-1 mr-2">
            Month
          </Text>

          {/* 12 Months in a single row with Drag-to-Scroll and Hidden Scrollbars */}
          <div
            ref={monthScrollRef}
            onMouseDown={onMonthMouseDown}
            onMouseMove={onMonthMouseMove}
            onMouseUp={onMonthMouseUp}
            onMouseLeave={onMonthMouseUp}
            style={{
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}
            className="flex-1 flex flex-row items-center gap-1 overflow-x-auto py-0.5 select-none [&::-webkit-scrollbar]:hidden cursor-grab active:cursor-grabbing"
          >
            {MONTH_NAMES.map((name, idx) => {
              const isSelected = idx === currentMonthIdx;
              const enabled = isMonthEnabled(idx);

              return (
                <div
                  key={name}
                  data-selected-month={isSelected ? 'true' : 'false'}
                  className="flex-1 min-w-[34px] shrink-0"
                >
                  <AppPressable
                    testID={`month-pill-${name}`}
                    onPress={() => enabled && handleSelectMonth(idx)}
                    disabled={!enabled}
                    className={`w-full py-1.5 px-0.5 rounded-xl items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-slate-900 shadow-xs'
                        : enabled
                        ? 'bg-stone-50 hover:bg-stone-100 border border-stone-200/60 cursor-pointer'
                        : 'bg-stone-50/40 opacity-25 cursor-not-allowed border border-transparent'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold text-center ${
                        isSelected
                          ? 'text-white'
                          : enabled
                          ? 'text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {name}
                    </Text>
                  </AppPressable>
                </div>
              );
            })}
          </div>
        </View>
      </View>
    );
  }

  // Native (iOS / Android)
  return (
    <View className="bg-white rounded-3xl p-3.5 md:p-4 border border-stone-200/80 shadow-2xs mb-6 gap-2.5">
      {/* ================= TOP ROW: YEARS ================= */}
      <View className="flex-row items-center justify-between pb-2 border-b border-stone-100">
        <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pl-1 mr-2">
          Year
        </Text>

        <ScrollView
          ref={yearScrollViewRef}
          horizontal
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row items-center gap-1.5 py-0.5"
          className="flex-grow-0"
        >
          {years.map((y) => {
            const isSelected = y === currentYear;
            return (
              <View key={y} className="shrink-0">
                <AppPressable
                  testID={`year-pill-${y}`}
                  haptic="selection"
                  onPress={() => handleSelectYear(y)}
                  className={`px-3 py-1 rounded-xl transition-all ${
                    isSelected
                      ? 'bg-slate-900 shadow-xs'
                      : 'bg-stone-50 hover:bg-stone-100 border border-stone-200/70'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      isSelected ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {y}
                  </Text>
                </AppPressable>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* ================= BOTTOM ROW: MONTHS ================= */}
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pl-1 mr-2">
          Month
        </Text>

        <ScrollView
          ref={monthScrollViewRef}
          horizontal
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row items-center gap-1 py-0.5"
          className="flex-1"
        >
          {MONTH_NAMES.map((name, idx) => {
            const isSelected = idx === currentMonthIdx;
            const enabled = isMonthEnabled(idx);

            return (
              <View key={name} className="min-w-[36px] shrink-0">
                <AppPressable
                  testID={`month-pill-${name}`}
                  haptic="selection"
                  onPress={() => enabled && handleSelectMonth(idx)}
                  disabled={!enabled}
                  className={`w-full py-1.5 px-2 rounded-xl items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-slate-900 shadow-xs'
                      : enabled
                      ? 'bg-stone-50 hover:bg-stone-100 border border-stone-200/60'
                      : 'bg-stone-50/40 opacity-25 border border-transparent'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold text-center ${
                      isSelected
                        ? 'text-white'
                        : enabled
                        ? 'text-slate-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {name}
                  </Text>
                </AppPressable>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}
