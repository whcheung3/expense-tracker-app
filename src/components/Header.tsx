import React from 'react';
import { View, Text } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuthLockStore } from '@/lib/auth-lock-store';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  isPrivate?: boolean;
  onTogglePrivacy?: () => void;
  showActions?: boolean;
  actionButton?: React.ReactNode;
}

export function Header({
  title = 'Good evening, Sam',
  subtitle,
  isPrivate = false,
  onTogglePrivacy,
  showActions = true,
  actionButton,
}: HeaderProps) {
  return (
    <View className="flex-row items-center justify-between py-4 mb-6 border-b border-stone-200/50 w-full">
      {/* Title & Subtitle (flex-1 with text truncation if needed to avoid pushing the button) */}
      <View className="flex-1 mr-2 sm:mr-4">
        <View className="flex-row items-center gap-2">
          <Text className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 tracking-tight" numberOfLines={1}>
            {title}
          </Text>
          {onTogglePrivacy && (
            <AppPressable
              onPress={onTogglePrivacy}
              haptic="selection"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="p-1 rounded-full hover:bg-stone-100 transition-colors"
            >
              <Ionicons
                name={isPrivate ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color="#64748B"
              />
            </AppPressable>
          )}
        </View>
        {subtitle && (
          <Text className="text-xs text-slate-500 font-medium mt-0.5" numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      {/* Action Buttons (Always pinned to the top right) */}
      {actionButton ? (
        <View className="shrink-0 flex-row items-center gap-2">
          {actionButton}
        </View>
      ) : showActions ? (
        <View className="shrink-0 flex-row items-center gap-2">
          <AppPressable
            onPress={() => useAuthLockStore.getState().lockApp()}
            accessibilityLabel="Lock App"
            haptic="selection"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="p-2 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <Ionicons name="lock-closed-outline" size={16} color="#64748B" />
          </AppPressable>
          <AppPressable
            onPress={() => router.navigate('/add')}
            haptic="medium"
            className="px-3.5 sm:px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 flex-row items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white whitespace-nowrap">Add Expense</Text>
          </AppPressable>
        </View>
      ) : null}
    </View>
  );
}
