import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { AppPressable } from './AppPressable';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { TabulateLogo } from './TabulateLogo';
import { useAuthLockStore } from '@/lib/auth-lock-store';

export default function Sidebar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    { name: 'Home', icon: 'home-outline', activeIcon: 'home', path: '/' },
    { name: 'Transactions', icon: 'receipt-outline', activeIcon: 'receipt', path: '/transactions' },
    { name: 'Tabular', icon: 'reader-outline', activeIcon: 'reader', path: '/tabular' },
    { name: 'Add Expense', icon: 'add-circle-outline', activeIcon: 'add-circle', path: '/add' },
    { name: 'Wallet', icon: 'card-outline', activeIcon: 'card', path: '/wallet' },
  ];

  return (
    <View
      className={`bg-[#FAF8F5] border-r border-stone-200/70 h-full flex-col transition-all duration-200 ${isCollapsed ? 'w-20 px-2' : 'w-64 px-4'
        }`}
      style={{ paddingTop: Math.max(16, insets.top), paddingBottom: Math.max(16, insets.bottom) }}
    >
      {/* Top Branding & Toggle */}
      <View>
        <View className={`flex-row items-center mb-8 pt-2 ${isCollapsed ? 'justify-center' : 'justify-between px-2'}`}>
          <AppPressable
            onPress={() => router.navigate('/')}
            className="flex-row items-center gap-2.5"
          >
            {/* Logo Badge: Tabulate Official Monogram */}
            <TabulateLogo size={36} />
            {!isCollapsed && (
              <View className="overflow-hidden">
                <Text className="text-base font-black text-slate-900 tracking-tight whitespace-nowrap">
                  TABULATE
                </Text>
                <Text className="text-[9px] font-bold text-slate-400 -mt-0.5 tracking-wider uppercase whitespace-nowrap">
                  Household Expenses
                </Text>
              </View>
            )}
          </AppPressable>

          {/* Collapse Toggle Button */}
          {!isCollapsed && (
            <AppPressable
              onPress={() => setIsCollapsed(true)}
              className="w-7 h-7 rounded-lg hover:bg-stone-200/60 items-center justify-center text-slate-400"
            >
              <Ionicons name="chevron-back" size={16} color="#64748B" />
            </AppPressable>
          )}
        </View>

        {/* Expand toggle when collapsed */}
        {isCollapsed && (
          <AppPressable
            onPress={() => setIsCollapsed(false)}
            className="w-8 h-8 mx-auto mb-6 rounded-lg hover:bg-stone-200/60 items-center justify-center text-slate-400"
          >
            <Ionicons name="chevron-forward" size={16} color="#64748B" />
          </AppPressable>
        )}

        {/* Main Navigation Links */}
        <View className="gap-1">
          {navItems.map((item) => {
            const isActive =
              pathname === item.path ||
              (item.path === '/' && (pathname === '' || pathname === '/index'));

            return (
              <AppPressable
                key={item.name}
                onPress={() => {
                  // navigate() replaces the target route's params, so a plain
                  // navigation to /add also drops any lingering editId — no
                  // query string ends up in the URL.
                  router.navigate(item.path as any);
                }}
                className={`flex-row items-center py-2.5 mb-1 rounded-2xl border ${isCollapsed ? 'justify-center px-0' : 'px-3.5'
                  } ${isActive
                    ? 'bg-white text-slate-900 shadow-xs border-stone-200/80'
                    : 'border-transparent hover:bg-stone-200/40 text-slate-600'
                  }`}
              >
                <View className={`w-5 items-center justify-center ${isActive ? 'opacity-100' : 'opacity-70'}`}>
                  <Ionicons
                    name={(isActive ? item.activeIcon : item.icon) as any}
                    size={20}
                    color={isActive ? '#0F172A' : '#64748B'}
                  />
                </View>
                {!isCollapsed && (
                  <Text
                    className={`ml-3 text-xs font-bold whitespace-nowrap ${isActive ? 'text-slate-900' : 'text-slate-600'
                      }`}
                  >
                    {item.name}
                  </Text>
                )}
              </AppPressable>
            );
          })}
        </View>
      </View>

      {/* Footer Lock Vault Button */}
      <View className="mt-auto pt-4 border-t border-stone-200/60">
        <AppPressable
          onPress={() => useAuthLockStore.getState().lockApp()}
          accessibilityLabel="Lock Vault"
          className={`flex-row items-center py-2.5 rounded-2xl hover:bg-stone-200/50 transition-colors ${
            isCollapsed ? 'justify-center px-0' : 'px-3.5'
          }`}
        >
          <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
          {!isCollapsed && (
            <Text className="ml-3 text-xs font-semibold text-slate-600 whitespace-nowrap">
              Lock Vault
            </Text>
          )}
        </AppPressable>
      </View>
    </View>
  );
}
