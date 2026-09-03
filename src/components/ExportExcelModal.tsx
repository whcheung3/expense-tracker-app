import React, { useState } from 'react';
import { View, Text, Modal, ActivityIndicator } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Category, Transaction, User, Account } from '../lib/types';
import { exportSingleMonthExcel, exportAllMonthsExcel } from '../lib/excel-export';
import { toast } from '../lib/toast-store';

interface ExportExcelModalProps {
  visible: boolean;
  onClose: () => void;
  selectedDate: Date;
  monthTransactions: Transaction[];
  categories: Category[];
  users: User[];
  accounts: Account[];
}

export function ExportExcelModal({
  visible,
  onClose,
  selectedDate,
  monthTransactions,
  categories,
  users,
  accounts,
}: ExportExcelModalProps) {
  const [isExporting, setIsExporting] = useState<'month' | 'all' | null>(null);

  const monthLabel = format(selectedDate, 'MMMM yyyy');
  const sheetName = format(selectedDate, 'MMM').toUpperCase() + format(selectedDate, 'yyyy');

  const handleExportMonth = async () => {
    setIsExporting('month');
    try {
      const filename = await exportSingleMonthExcel(
        selectedDate,
        monthTransactions,
        categories,
        users,
        accounts
      );
      toast.success(`Exported ${filename}`);
      onClose();
    } catch (e: any) {
      console.error('Failed to export month Excel:', e);
      toast.error('Failed to export Excel: ' + (e?.message || 'Unknown error'));
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportAll = async () => {
    setIsExporting('all');
    try {
      const filename = await exportAllMonthsExcel(categories, users, accounts);
      toast.success(`Exported ${filename}`);
      onClose();
    } catch (e: any) {
      console.error('Failed to export all history Excel:', e);
      toast.error('Failed to export all history: ' + (e?.message || 'Unknown error'));
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/50 items-center justify-center p-4">
        <View className="bg-white rounded-3xl p-6 w-full max-w-[440px] shadow-2xl border border-stone-200">
          
          {/* Header */}
          <View className="flex-row justify-between items-center mb-4 pb-3 border-b border-stone-100">
            <View className="flex-row items-center gap-2.5">
              <View className="w-10 h-10 rounded-2xl bg-emerald-50 items-center justify-center border border-emerald-100">
                <Ionicons name="document-text" size={22} color="#059669" />
              </View>
              <View>
                <Text className="text-lg font-bold text-slate-900">Export to Excel</Text>
                <Text className="text-xs text-slate-500">Spreadsheet (.xlsx) matching original format</Text>
              </View>
            </View>
            <AppPressable
              testID="close-export-modal"
              onPress={onClose}
              haptic="selection"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="p-1 rounded-full hover:bg-stone-100 transition-colors"
            >
              <Ionicons name="close" size={20} color="#94A3B8" />
            </AppPressable>
          </View>

          {/* Export Options */}
          <View className="gap-3 my-2">
            
            {/* Option 1: Current Month */}
            <AppPressable
              testID="export-current-month-btn"
              disabled={isExporting !== null}
              onPress={handleExportMonth}
              haptic="medium"
              className="p-4 rounded-2xl border border-stone-200 hover:border-emerald-500 bg-stone-50/60 hover:bg-emerald-50/40 transition-all flex-row items-center justify-between"
            >
              <View className="flex-1 mr-3">
                <View className="flex-row items-center gap-2 mb-1">
                  <Text className="text-sm font-bold text-slate-900">{monthLabel}</Text>
                  <View className="px-2 py-0.5 rounded-full bg-emerald-100">
                    <Text className="text-[10px] font-bold text-emerald-800">{sheetName}</Text>
                  </View>
                </View>
                <Text className="text-xs text-slate-500">
                  Export {monthTransactions.length} transactions with Rachel vs Sam split columns & formulas.
                </Text>
              </View>
              {isExporting === 'month' ? (
                <ActivityIndicator size="small" color="#059669" />
              ) : (
                <View className="w-8 h-8 rounded-full bg-emerald-600 items-center justify-center shrink-0">
                  <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                </View>
              )}
            </AppPressable>

            {/* Option 2: Full History (Multi-Tab Workbook) */}
            <AppPressable
              testID="export-all-history-btn"
              disabled={isExporting !== null}
              onPress={handleExportAll}
              haptic="medium"
              className="p-4 rounded-2xl border border-stone-200 hover:border-emerald-500 bg-stone-50/60 hover:bg-emerald-50/40 transition-all flex-row items-center justify-between"
            >
              <View className="flex-1 mr-3">
                <View className="flex-row items-center gap-2 mb-1">
                  <Text className="text-sm font-bold text-slate-900">All-Time History</Text>
                  <View className="px-2 py-0.5 rounded-full bg-slate-200">
                    <Text className="text-[10px] font-bold text-slate-700">Multi-Tab</Text>
                  </View>
                </View>
                <Text className="text-xs text-slate-500">
                  Export complete household records across all months, organized into individual monthly tabs.
                </Text>
              </View>
              {isExporting === 'all' ? (
                <ActivityIndicator size="small" color="#059669" />
              ) : (
                <View className="w-8 h-8 rounded-full bg-slate-900 items-center justify-center shrink-0">
                  <Ionicons name="documents-outline" size={16} color="#FFFFFF" />
                </View>
              )}
            </AppPressable>
          </View>

          {/* Footer Info */}
          <View className="mt-4 pt-3 border-t border-stone-100 flex-row items-center justify-between">
            <Text className="text-[11px] text-slate-400">
              Format: 12-column layout • .xlsx • Formulas included
            </Text>
            <AppPressable
              onPress={onClose}
              haptic="selection"
              className="px-3 py-1.5 rounded-xl hover:bg-stone-100 transition-colors"
            >
              <Text className="text-xs font-semibold text-slate-600">Cancel</Text>
            </AppPressable>
          </View>

        </View>
      </View>
    </Modal>
  );
}
