import React, { useState, useEffect, useCallback } from 'react';
import { View, Text } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_META } from '../lib/constants';
import { formatExpenseDisplay } from '../lib/format';
import { format } from 'date-fns';
import { parseLocalDate } from '../lib/date-utils';
import { router } from 'expo-router';
import { Transaction, Category, User, Account } from '../lib/types';
import { api } from '../lib/api';

import { useAppStore } from '../lib/app-store';

interface RecentTransactionsWidgetProps {
  categories: Category[];
  users: User[];
  accounts: Account[];
  isPrivate?: boolean;
}

export function RecentTransactionsWidget({
  categories,
  users,
  accounts,
  isPrivate = false,
}: RecentTransactionsWidgetProps) {
  const { transactions } = useAppStore();
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchLatest = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await api.getLatestTransactions(10);
      setRecentTransactions(data);
    } catch (e) {
      console.error('Failed to fetch latest transactions:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch and update on transactions change (silent non-blocking)
  useEffect(() => {
    fetchLatest();
  }, [transactions, fetchLatest]);

  return (
    <View className="bg-white rounded-3xl p-5 border border-stone-200/80 shadow-2xs mb-6">
      {/* Widget Header */}
      <View className="flex-row items-center justify-between mb-4">
        <View>
          <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Recent Transactions
          </Text>
          <Text className="text-[11px] font-semibold text-slate-500 mt-0.5">
            Latest 10 entries
          </Text>
        </View>
        <AppPressable
          onPress={() => router.navigate('/transactions')}
          className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-stone-50 hover:bg-stone-100 transition-all border border-stone-200/60"
        >
          <Text className="text-[11px] font-bold text-slate-700">View all</Text>
          <Ionicons name="chevron-forward" size={12} color="#475569" />
        </AppPressable>
      </View>

      {/* Transactions List */}
      {recentTransactions.length === 0 ? (
        <View className="py-6 items-center justify-center">
          <View className="w-10 h-10 rounded-full bg-stone-50 items-center justify-center mb-2">
            <Ionicons name="receipt-outline" size={18} color="#94A3B8" />
          </View>
          <Text className="text-xs font-semibold text-slate-400 text-center">
            No transactions recorded
          </Text>
        </View>
      ) : (
        <View className="gap-2.5">
          {recentTransactions.map((txn) => {
            const cat = categories.find((c) => c.id === txn.category_id);
            const paidBy = users.find((u) => u.id === txn.paid_by);
            const account = accounts.find((a) => a.id === txn.account_id);
            const catMeta = CATEGORY_META[cat?.name || 'Other'] || CATEGORY_META['Other'];

            return (
              <AppPressable
                key={txn.id}
                testID={`recent-txn-${txn.id}`}
                onPress={() => router.navigate(`/transactions?openId=${txn.id}&ts=${Date.now()}`)}
                className="flex-row items-center justify-between py-2 border-b border-stone-100 last:border-0 hover:bg-stone-50/60 rounded-xl px-1 -mx-1 transition-all cursor-pointer"
              >
                {/* Left: Icon & Details */}
                <View className="flex-row items-center gap-3 flex-1 shrink min-w-0 pr-2">
                  <View
                    className="w-8 h-8 rounded-xl items-center justify-center flex-shrink-0 shadow-2xs"
                    style={{ backgroundColor: catMeta.bg }}
                  >
                    <Ionicons name={catMeta.icon as any} size={15} color={catMeta.color} />
                  </View>
                  <View className="flex-1 shrink min-w-0">
                    <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                      {txn.item}
                    </Text>
                    <Text className="text-[10.5px] font-medium text-slate-400 mt-0.5" numberOfLines={1}>
                      {format(parseLocalDate(txn.date), 'MMM d')} • {paidBy?.name || 'User'} • {account?.name || 'Cash'}
                    </Text>
                  </View>
                </View>

                {/* Right: Amount */}
                <View className="items-end flex-shrink-0">
                  {isPrivate ? (
                    <Text className="text-xs font-bold text-slate-900">••••</Text>
                  ) : (() => {
                    const { text, isRefund, isZero } = formatExpenseDisplay(txn.total_amount);
                    return (
                      <Text
                        className={`text-xs font-bold ${
                          isRefund
                            ? 'text-emerald-600'
                            : isZero
                            ? 'text-slate-500'
                            : 'text-slate-900'
                        }`}
                      >
                        {text}
                      </Text>
                    );
                  })()}
                  <Text className="text-[9px] font-medium text-slate-400">CAD</Text>
                </View>
              </AppPressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
