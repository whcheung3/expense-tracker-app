import React, { useState } from 'react';
import { View, Text, Platform } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import {
  format,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
  subDays,
} from 'date-fns';

interface CalendarPopoverProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateStr: string) => void;
  onClose: () => void;
}

export function CalendarPopover({ selectedDate, onSelectDate, onClose }: CalendarPopoverProps) {
  const initialDate = selectedDate ? new Date(selectedDate + 'T12:00:00') : new Date();
  const [currentMonth, setCurrentMonth] = useState<Date>(initialDate);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: startDate, end: endDate });
  const weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const selectedDateObj = selectedDate ? new Date(selectedDate + 'T12:00:00') : new Date();

  return (
    <>
      {/* Invisible full-screen backdrop to dismiss on outside click */}
      {Platform.OS === 'web' ? (
        <div
          data-testid="calendar-backdrop"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-transparent cursor-default"
        />
      ) : (
        <AppPressable
          testID="calendar-backdrop"
          onPress={onClose}
          className="absolute inset-0 z-40 bg-transparent"
        />
      )}

      <View
        className="absolute top-full left-0 mt-2 z-50 bg-white rounded-3xl p-4 md:p-5 border border-stone-200 shadow-2xl"
        style={{ width: 320, minWidth: 320, maxWidth: 340 }}
      >
      {/* Header: Navigation */}
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-sm font-bold text-slate-900 tracking-tight">
          {format(currentMonth, 'MMMM yyyy')}
        </Text>
        <View className="flex-row items-center gap-1">
          <AppPressable
            testID="calendar-prev-month"
            onPress={() => setCurrentMonth(subMonths(currentMonth, 1))}
            className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 items-center justify-center transition-all"
          >
            <Ionicons name="chevron-back" size={16} color="#0F172A" />
          </AppPressable>
          <AppPressable
            testID="calendar-next-month"
            onPress={() => setCurrentMonth(addMonths(currentMonth, 1))}
            className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 items-center justify-center transition-all"
          >
            <Ionicons name="chevron-forward" size={16} color="#0F172A" />
          </AppPressable>
        </View>
      </View>

      {/* Week Day Labels */}
      <View className="flex-row w-full mb-1">
        {weekDays.map((day, idx) => (
          <View key={idx} style={{ width: '14.2857%' }} className="items-center justify-center py-1">
            <Text className="text-[11px] font-bold text-slate-400 uppercase">
              {day}
            </Text>
          </View>
        ))}
      </View>

      {/* Days Grid (Exact 7-column alignment) */}
      <View className="flex-row flex-wrap w-full">
        {days.map((day, idx) => {
          const isSelected = isSameDay(day, selectedDateObj);
          const isCurrentMonth = isSameMonth(day, currentMonth);
          const isCurrentDay = isToday(day);

          return (
            <View
              key={idx}
              testID={isSelected ? 'calendar-selected-day' : undefined}
              style={{ width: '14.2857%' }}
              className="items-center justify-center p-0.5"
            >
              <AppPressable
                testID={`calendar-day-${format(day, 'yyyy-MM-dd')}`}
                onPress={() => {
                  onSelectDate(format(day, 'yyyy-MM-dd'));
                  onClose();
                }}
                className={`w-9 h-9 items-center justify-center rounded-xl transition-all relative ${
                  isSelected
                    ? 'bg-slate-900 shadow-xs'
                    : isCurrentMonth
                    ? 'hover:bg-stone-100'
                    : 'opacity-30'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected
                      ? 'text-white font-bold'
                      : isCurrentMonth
                      ? 'text-slate-800'
                      : 'text-slate-400'
                  }`}
                >
                  {format(day, 'd')}
                </Text>
                {isCurrentDay && !isSelected && (
                  <View testID="calendar-today-dot" className="absolute bottom-1 w-1 h-1 rounded-full bg-purple-600" />
                )}
              </AppPressable>
            </View>
          );
        })}
      </View>

      {/* Bottom Quick Presets */}
      <View className="flex-row items-center justify-between mt-4 pt-3 border-t border-stone-100">
        <View className="flex-row gap-2">
          <AppPressable
            onPress={() => {
              onSelectDate(format(new Date(), 'yyyy-MM-dd'));
              onClose();
            }}
            className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200"
          >
            <Text className="text-[10px] font-bold text-slate-700">Today</Text>
          </AppPressable>
          <AppPressable
            onPress={() => {
              onSelectDate(format(subDays(new Date(), 1), 'yyyy-MM-dd'));
              onClose();
            }}
            className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200"
          >
            <Text className="text-[10px] font-bold text-slate-700">Yesterday</Text>
          </AppPressable>
        </View>

        <AppPressable onPress={onClose} className="px-3 py-1 rounded-lg bg-slate-900">
          <Text className="text-[10px] font-bold text-white">Done</Text>
        </AppPressable>
      </View>
    </View>
  </>
);
}
