import React, { useEffect } from 'react';
import { Slot } from 'expo-router';
import { View, useWindowDimensions, Platform, ActivityIndicator } from 'react-native';
import Sidebar from '@/components/Sidebar';
import { ToastContainer } from '@/components/ToastContainer';
import { MasterPasswordGate } from '@/components/MasterPasswordGate';
import { useAppStore } from '@/lib/app-store';
import { useAuthLockStore } from '@/lib/auth-lock-store';
import { Analytics } from '@vercel/analytics/react';
import '../global.css';

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768 && Platform.OS === 'web';
  const { fetchInitialData } = useAppStore();
  const { isUnlocked, isLoading, checkAuthStatus } = useAuthLockStore();

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    if (isUnlocked) {
      fetchInitialData();
    }
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'Tabulate | Household Expenses';
      let meta = document.querySelector('meta[name="viewport"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'viewport');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no, viewport-fit=cover');
    }
  }, [isUnlocked, fetchInitialData]);

  if (isLoading) {
    return (
      <View className="flex-1 bg-[#FAF8F5] items-center justify-center">
        <ActivityIndicator size="large" color="#059669" />
      </View>
    );
  }

  if (!isUnlocked) {
    return <MasterPasswordGate />;
  }

  return (
    <View className="flex-1 bg-[#FAF8F5] flex-row">
      <ToastContainer />
      {isDesktop && <Sidebar />}
      <View className="flex-1 bg-[#FAF8F5] h-full overflow-y-auto">
        <Slot />
      </View>
      {Platform.OS === 'web' && <Analytics />}
    </View>
  );
}
