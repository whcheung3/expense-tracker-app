import React, { useEffect } from 'react';
import { Slot } from 'expo-router';
import { View, useWindowDimensions, Platform } from 'react-native';
import Sidebar from '@/components/Sidebar';
import { ToastContainer } from '@/components/ToastContainer';
import { useAppStore } from '@/lib/app-store';
import { Analytics } from '@vercel/analytics/react';
import '../global.css';

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768 && Platform.OS === 'web';
  const { fetchInitialData } = useAppStore();

  useEffect(() => {
    fetchInitialData();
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
  }, [fetchInitialData]);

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
