import React, { useRef, useCallback } from 'react';
import { View, Text, ScrollView, Platform } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_META, QUICK_FILTERS } from '../lib/constants';

interface CategorySelectorBarProps {
  selectedFilter: string;
  onSelectFilter: (filter: string) => void;
}

/**
 * Drag-to-scroll category selector bar with < > quick scroll arrows,
 * matching the MonthSelectorBar interaction pattern.
 */
export function CategorySelectorBar({
  selectedFilter,
  onSelectFilter,
}: CategorySelectorBarProps) {
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollContainerRef = useRef<any>(null);

  // Mouse drag-to-scroll state
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);

  // Web drag-to-scroll handlers
  const handleMouseDown = useCallback((e: any) => {
    if (Platform.OS !== 'web' || !scrollContainerRef.current) return;
    isMouseDownRef.current = true;
    hasDraggedRef.current = false;
    startXRef.current = e.pageX - scrollContainerRef.current.offsetLeft;
    scrollLeftRef.current = scrollContainerRef.current.scrollLeft;
  }, []);

  const handleMouseMove = useCallback((e: any) => {
    if (!isMouseDownRef.current || Platform.OS !== 'web' || !scrollContainerRef.current) return;
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.5;
    if (Math.abs(walk) > 4) {
      hasDraggedRef.current = true;
    }
    scrollContainerRef.current.scrollLeft = scrollLeftRef.current - walk;
  }, []);

  const handleMouseUp = useCallback(() => {
    isMouseDownRef.current = false;
  }, []);

  const handleMouseLeave = useCallback(() => {
    isMouseDownRef.current = false;
  }, []);

  // Quick arrow scroll handlers
  const handleScrollLeft = useCallback(() => {
    if (Platform.OS === 'web' && scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -260, behavior: 'smooth' });
    } else if (scrollViewRef.current) {
      // @ts-ignore
      scrollViewRef.current.scrollTo({ x: Math.max(0, scrollLeftRef.current - 260), animated: true });
    }
  }, []);

  const handleScrollRight = useCallback(() => {
    if (Platform.OS === 'web' && scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 260, behavior: 'smooth' });
    } else if (scrollViewRef.current) {
      // @ts-ignore
      scrollViewRef.current.scrollTo({ x: scrollLeftRef.current + 260, animated: true });
    }
  }, []);

  return (
    <View className="w-full select-none flex-row items-center gap-2">
      {/* < Left Quick Scroll Button */}
      <AppPressable
        testID="category-filter-scroll-left"
        onPress={handleScrollLeft}
        className="w-8 h-8 rounded-full bg-white border border-stone-200/80 items-center justify-center shadow-2xs hover:bg-stone-50 transition-all flex-shrink-0"
      >
        <Ionicons name="chevron-back" size={14} color="#0F172A" />
      </AppPressable>

      {/* Scrollable Category Pills */}
      <View className="flex-1 overflow-hidden">
        <ScrollView
          testID="category-filter-scroll"
          horizontal
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          className="flex-row overflow-x-auto"
          contentContainerStyle={{ paddingHorizontal: 2, paddingVertical: 4 }}
          // @ts-ignore
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          ref={(ref: any) => {
            // @ts-ignore
            scrollViewRef.current = ref;
            if (ref && Platform.OS === 'web') {
              scrollContainerRef.current = (ref.getScrollableNode && ref.getScrollableNode()) || ref;
            }
          }}
        >
          {QUICK_FILTERS.map((chip) => {
            const isSelected = selectedFilter === chip;
            const meta = chip === 'All' ? null : (CATEGORY_META[chip] || CATEGORY_META['Other']);
            return (
              <View key={chip} className="mr-2">
                <AppPressable
                  testID={`category-filter-${chip}`}
                  haptic="selection"
                  onPress={() => {
                    if (hasDraggedRef.current) {
                      hasDraggedRef.current = false;
                      return;
                    }
                    onSelectFilter(chip);
                  }}
                  className={`px-3.5 py-1.5 rounded-full border flex-row items-center gap-1.5 transition-all ${
                    isSelected
                      ? 'bg-slate-900 border-slate-900 shadow-xs'
                      : 'bg-white border-stone-200/80 hover:bg-stone-100/70'
                  }`}
                >
                  {chip === 'All' ? (
                    <Ionicons name="grid-outline" size={12} color={isSelected ? '#FFFFFF' : '#64748B'} />
                  ) : meta ? (
                    <Ionicons name={meta.icon as any} size={12} color={isSelected ? '#FFFFFF' : meta.color} />
                  ) : null}
                  <Text
                    className={`font-bold text-xs whitespace-nowrap ${
                      isSelected ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {chip}
                  </Text>
                </AppPressable>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* > Right Quick Scroll Button */}
      <AppPressable
        testID="category-filter-scroll-right"
        onPress={handleScrollRight}
        className="w-8 h-8 rounded-full bg-white border border-stone-200/80 items-center justify-center shadow-2xs hover:bg-stone-50 transition-all flex-shrink-0"
      >
        <Ionicons name="chevron-forward" size={14} color="#0F172A" />
      </AppPressable>
    </View>
  );
}
