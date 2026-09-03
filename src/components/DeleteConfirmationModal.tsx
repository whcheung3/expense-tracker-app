import React from 'react';
import { View, Text, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppPressable } from './AppPressable';

interface DeleteConfirmationModalProps {
  visible: boolean;
  title?: string;
  itemTitle?: string;
  amount?: number;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting?: boolean;
}

export function DeleteConfirmationModal({
  visible,
  title = 'Delete Expense?',
  itemTitle,
  amount,
  onClose,
  onConfirm,
  isDeleting = false,
}: DeleteConfirmationModalProps) {
  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      {/* Backdrop */}
      <View className="flex-1 bg-slate-900/60 backdrop-blur-xs items-center justify-center p-4">
        <AppPressable
          testID="delete-confirmation-backdrop"
          onPress={onClose}
          className="absolute inset-0"
        />

        {/* Dialog Card - Wider max-w-md with dedicated item summary */}
        <View className="w-full max-w-md bg-white rounded-3xl p-6 md:p-7 shadow-2xl border border-stone-200/80 z-50">
          
          {/* Header Icon */}
          <View className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 items-center justify-center mb-3.5 self-center shadow-2xs">
            <Ionicons name="trash-outline" size={22} color="#E11D48" />
          </View>

          {/* Title */}
          <Text className="text-lg font-black text-slate-900 text-center mb-4">
            {title}
          </Text>
          
          {/* Dedicated Item Summary Card */}
          {itemTitle && (
            <View className="w-full bg-stone-50 border border-stone-200/80 rounded-2xl p-4 mb-4 items-center justify-center gap-1">
              <Text className="text-sm font-bold text-slate-900 text-center" numberOfLines={2}>
                {itemTitle}
              </Text>
              {amount !== undefined && (
                <Text className="text-base font-black text-rose-600 text-center font-mono">
                  ${amount.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CAD
                </Text>
              )}
            </View>
          )}

          {/* Subtitle Warning */}
          <Text className="text-xs text-slate-500 text-center leading-relaxed mb-6">
            Are you sure you want to delete this record? This action cannot be undone.
          </Text>

          {/* Action Buttons */}
          <View className="flex-row gap-3">
            <AppPressable
              onPress={onClose}
              disabled={isDeleting}
              className="flex-1 py-3 rounded-2xl bg-stone-100 hover:bg-stone-200 border border-stone-200/80 items-center justify-center transition-all cursor-pointer"
            >
              <Text className="text-xs font-bold text-slate-700">
                Cancel
              </Text>
            </AppPressable>

            <AppPressable
              onPress={onConfirm}
              disabled={isDeleting}
              className={`flex-1 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 items-center justify-center shadow-xs transition-all cursor-pointer ${
                isDeleting ? 'opacity-70' : ''
              }`}
            >
              <Text className="text-xs font-bold text-white">
                {isDeleting ? 'Deleting...' : 'Delete'}
              </Text>
            </AppPressable>
          </View>

        </View>
      </View>
    </Modal>
  );
}
