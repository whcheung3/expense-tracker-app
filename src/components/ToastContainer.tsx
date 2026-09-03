import React from 'react';
import { View, Text } from 'react-native';
import { useToastStore } from '../lib/toast-store';
import { Ionicons } from '@expo/vector-icons';
import { AppPressable } from './AppPressable';

export function ToastContainer() {
  const { message, type, visible, hideToast } = useToastStore();

  if (!visible || !message) return null;

  const bgStyle =
    type === 'success'
      ? 'bg-slate-900 border-emerald-500/40 text-white'
      : type === 'error'
      ? 'bg-rose-950 border-rose-500/40 text-white'
      : 'bg-slate-900 border-slate-700 text-white';

  const iconName =
    type === 'success'
      ? 'checkmark-circle'
      : type === 'error'
      ? 'alert-circle'
      : 'information-circle';

  const iconColor =
    type === 'success' ? '#34D399' : type === 'error' ? '#F87171' : '#60A5FA';

  return (
    <View
      className="absolute top-6 left-0 right-0 z-50 items-center justify-center pointer-events-box-none px-4"
      style={{ pointerEvents: 'box-none' } as any}
    >
      <AppPressable
        onPress={hideToast}
        className={`flex-row items-center px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-md max-w-md ${bgStyle}`}
      >
        <Ionicons name={iconName as any} size={20} color={iconColor} />
        <Text className="text-sm font-semibold text-white ml-2.5 mr-3 flex-shrink">
          {message}
        </Text>
        <Ionicons name="close" size={16} color="#94A3B8" />
      </AppPressable>
    </View>
  );
}
