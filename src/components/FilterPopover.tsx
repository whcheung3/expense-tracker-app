import React, { useState } from 'react';
import { View, Text, TextInput } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { CATEGORY_META, getCardMetadata } from '../lib/constants';

interface FilterPopoverProps {
  categories: { id: string; name: string }[];
  accounts: { id: string; name: string; user_id?: string; theme_key?: string | null; type?: string; card_type?: string | null; network?: string | null; sort_order?: number }[];
  users: { id: string; name: string }[];
  selectedCategories: string[];
  selectedAccounts: string[];
  selectedUsers: string[];
  onToggleCategory: (id: string) => void;
  onToggleAccount: (id: string) => void;
  onToggleUser: (id: string) => void;
  onClearAll: () => void;
}

export function FilterPopover({
  categories,
  accounts,
  users,
  selectedCategories,
  selectedAccounts,
  selectedUsers,
  onToggleCategory,
  onToggleAccount,
  onToggleUser,
  onClearAll,
}: FilterPopoverProps) {
  const [filterSearch, setFilterSearch] = useState('');

  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(filterSearch.toLowerCase())
  );

  const filteredAccounts = accounts.filter((a) =>
    a.name.toLowerCase().includes(filterSearch.toLowerCase())
  );

  const rachel = users.find((u) => u.name.toLowerCase().includes('ra')) || users[0];
  const sam = users.find((u) => u.name.toLowerCase().includes('sam')) || users[1];

  const rachelAccounts = filteredAccounts.filter((a) => a.user_id === rachel?.id);
  const samAccounts = filteredAccounts.filter((a) => a.user_id === sam?.id);
  const otherAccounts = filteredAccounts.filter(
    (a) => a.user_id !== rachel?.id && a.user_id !== sam?.id
  );

  const isRachelOnly = selectedUsers.length === 1 && selectedUsers.includes(rachel?.id);
  const isSamOnly = selectedUsers.length === 1 && selectedUsers.includes(sam?.id);

  return (
    <View className="bg-white rounded-3xl p-5 border border-stone-200/80 shadow-xs w-full">
      {/* Header with Clear Button */}
      <View className="flex-row items-center justify-between mb-3 pb-2 border-b border-stone-100">
        <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider">
          Filter Transactions
        </Text>
        <AppPressable onPress={onClearAll}>
          <Text className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">Clear all</Text>
        </AppPressable>
      </View>

      {/* Filter Search */}
      <View className="flex-row items-center bg-stone-50 rounded-xl px-3 py-2 border border-stone-200/70 mb-4">
        <Ionicons name="search" size={14} color="#94A3B8" />
        <TextInput
          placeholder="Filter categories or accounts..."
          value={filterSearch}
          onChangeText={setFilterSearch}
          placeholderTextColor="#94A3B8"
          className="flex-1 text-xs text-slate-800 ml-2 py-0"
          style={{ outlineStyle: 'none' } as any}
        />
      </View>

      <View className="gap-4">
        {/* Filter by User */}
        <View className="mb-4">
          <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            Paid By
          </Text>
          <View className="flex-row gap-2">
            {users.map((u) => {
              const isChecked = selectedUsers.includes(u.id);
              return (
                <AppPressable
                  key={u.id}
                  onPress={() => onToggleUser(u.id)}
                  className={`flex-1 py-1.5 px-3 rounded-xl border flex-row items-center justify-between ${
                    isChecked
                      ? 'bg-slate-900 border-slate-900'
                      : 'bg-stone-50 border-stone-200/80 hover:bg-stone-100'
                  }`}
                >
                  <Text className={`text-xs font-semibold ${isChecked ? 'text-white' : 'text-slate-700'}`}>
                    {u.name}
                  </Text>
                  {isChecked && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
                </AppPressable>
              );
            })}
          </View>
        </View>

        {/* Filter by Accounts (Divided by Person) */}
        <View className="mb-4">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Accounts
            </Text>
            {selectedAccounts.length > 0 && (
              <Text className="text-[10px] font-semibold text-slate-500">
                {selectedAccounts.length} selected
              </Text>
            )}
          </View>

          <View className="gap-3">
            {/* Rachel's Accounts Section */}
            {rachelAccounts.length > 0 && (
              <View className={`gap-1.5 ${isSamOnly ? 'opacity-40' : 'opacity-100'}`}>
                <View className="flex-row items-center justify-between px-1.5 py-1 bg-amber-50/80 rounded-lg border border-amber-200/50 mb-1">
                  <View className="flex-row items-center gap-1.5">
                    <View className="w-4 h-4 items-center justify-center shadow-2xs">
                      <Svg width="16" height="16" viewBox="0 0 16 16">
                        <Circle cx="8" cy="8" r="8" fill="#FBBF24" />
                        <SvgText x="8" y="8.5" textAnchor="middle" alignmentBaseline="middle" fontSize="9" fontWeight="900" fill="#0F172A">
                          R
                        </SvgText>
                      </Svg>
                    </View>
                    <Text className="text-[11px] font-bold text-slate-800">
                      {rachel?.name || 'Rachel'}'s Accounts
                    </Text>
                  </View>
                  <Text className="text-[9px] font-semibold text-amber-800">
                    {rachelAccounts.length} cards
                  </Text>
                </View>

                {rachelAccounts.map((act) => {
                  const isChecked = selectedAccounts.includes(act.id);
                  const cardMeta = getCardMetadata(act as any, rachel as any);
                  const isDisabled = isSamOnly;
                  return (
                    <AppPressable
                      key={act.id}
                      disabled={isDisabled}
                      onPress={() => onToggleAccount(act.id)}
                      className={`flex-row items-center justify-between py-1.5 px-2 rounded-lg transition-all ${
                        isDisabled ? 'cursor-not-allowed' : 'hover:bg-stone-50'
                      }`}
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        {/* Mini Card Face Icon */}
                        <View
                          className="w-7 h-[18px] rounded-[4px] items-center justify-center overflow-hidden shadow-2xs flex-shrink-0"
                          style={{ backgroundColor: cardMeta.bgGradient[0] }}
                        >
                          <Ionicons
                            name={cardMeta.cardType === 'Cash' ? 'cash-outline' : 'card-outline'}
                            size={10}
                            color={cardMeta.textColor}
                          />
                        </View>
                        <Text className="text-xs font-medium text-slate-700 truncate">{act.name}</Text>
                      </View>
                      <View
                        className={`w-4 h-4 rounded border items-center justify-center ${
                          isChecked ? 'bg-slate-900 border-slate-900' : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isChecked && <Ionicons name="checkmark" size={10} color="#FFFFFF" />}
                      </View>
                    </AppPressable>
                  );
                })}
              </View>
            )}

            {/* Divider between Rachel and Sam's accounts */}
            {rachelAccounts.length > 0 && samAccounts.length > 0 && (
              <View className="border-t border-stone-200/70 my-1" />
            )}

            {/* Sam's Accounts Section */}
            {samAccounts.length > 0 && (
              <View className={`gap-1.5 ${isRachelOnly ? 'opacity-40' : 'opacity-100'}`}>
                <View className="flex-row items-center justify-between px-1.5 py-1 bg-blue-50/80 rounded-lg border border-blue-200/50 mb-1">
                  <View className="flex-row items-center gap-1.5">
                    <View className="w-4 h-4 items-center justify-center shadow-2xs">
                      <Svg width="16" height="16" viewBox="0 0 16 16">
                        <Circle cx="8" cy="8" r="8" fill="#3B82F6" />
                        <SvgText x="8" y="8.5" textAnchor="middle" alignmentBaseline="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                          S
                        </SvgText>
                      </Svg>
                    </View>
                    <Text className="text-[11px] font-bold text-slate-800">
                      {sam?.name || 'Sam'}'s Accounts
                    </Text>
                  </View>
                  <Text className="text-[9px] font-semibold text-blue-800">
                    {samAccounts.length} cards
                  </Text>
                </View>

                {samAccounts.map((act) => {
                  const isChecked = selectedAccounts.includes(act.id);
                  const cardMeta = getCardMetadata(act as any, sam as any);
                  const isDisabled = isRachelOnly;
                  return (
                    <AppPressable
                      key={act.id}
                      disabled={isDisabled}
                      onPress={() => onToggleAccount(act.id)}
                      className={`flex-row items-center justify-between py-1.5 px-2 rounded-lg transition-all ${
                        isDisabled ? 'cursor-not-allowed' : 'hover:bg-stone-50'
                      }`}
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        {/* Mini Card Face Icon */}
                        <View
                          className="w-7 h-[18px] rounded-[4px] items-center justify-center overflow-hidden shadow-2xs flex-shrink-0"
                          style={{ backgroundColor: cardMeta.bgGradient[0] }}
                        >
                          <Ionicons
                            name={cardMeta.cardType === 'Cash' ? 'cash-outline' : 'card-outline'}
                            size={10}
                            color={cardMeta.textColor}
                          />
                        </View>
                        <Text className="text-xs font-medium text-slate-700 truncate">{act.name}</Text>
                      </View>
                      <View
                        className={`w-4 h-4 rounded border items-center justify-center ${
                          isChecked ? 'bg-slate-900 border-slate-900' : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isChecked && <Ionicons name="checkmark" size={10} color="#FFFFFF" />}
                      </View>
                    </AppPressable>
                  );
                })}
              </View>
            )}

            {/* Other / Shared accounts if any */}
            {otherAccounts.length > 0 && (
              <View className="gap-1.5">
                <View className="border-t border-stone-200/70 my-1" />
                <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Other Accounts
                </Text>
                {otherAccounts.map((act) => {
                  const isChecked = selectedAccounts.includes(act.id);
                  const cardMeta = getCardMetadata(act as any);
                  return (
                    <AppPressable
                      key={act.id}
                      onPress={() => onToggleAccount(act.id)}
                      className="flex-row items-center justify-between py-1.5 px-2 rounded-lg hover:bg-stone-50"
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        <View
                          className="w-7 h-[18px] rounded-[4px] items-center justify-center overflow-hidden shadow-2xs flex-shrink-0"
                          style={{ backgroundColor: cardMeta.bgGradient[0] }}
                        >
                          <Ionicons
                            name={cardMeta.cardType === 'Cash' ? 'cash-outline' : 'card-outline'}
                            size={10}
                            color={cardMeta.textColor}
                          />
                        </View>
                        <Text className="text-xs font-medium text-slate-700 truncate">{act.name}</Text>
                      </View>
                      <View
                        className={`w-4 h-4 rounded border items-center justify-center ${
                          isChecked ? 'bg-slate-900 border-slate-900' : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isChecked && <Ionicons name="checkmark" size={10} color="#FFFFFF" />}
                      </View>
                    </AppPressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>

        {/* Filter by Categories */}
        <View>
          <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            Categories
          </Text>
          <View className="gap-1.5">
            {filteredCategories.map((cat) => {
              const isChecked = selectedCategories.includes(cat.id);
              const meta = CATEGORY_META[cat.name] || CATEGORY_META['Other'];
              return (
                <AppPressable
                  key={cat.id}
                  onPress={() => onToggleCategory(cat.id)}
                  className="flex-row items-center justify-between py-1.5 px-2 rounded-lg hover:bg-stone-50"
                >
                  <View className="flex-row items-center gap-2">
                    <View
                      className="w-5 h-5 rounded-md items-center justify-center"
                      style={{ backgroundColor: meta.bg }}
                    >
                      <Ionicons name={meta.icon as any} size={11} color={meta.color} />
                    </View>
                    <Text className="text-xs font-medium text-slate-700">{cat.name}</Text>
                  </View>
                  <View
                    className={`w-4 h-4 rounded border items-center justify-center ${
                      isChecked ? 'bg-slate-900 border-slate-900' : 'border-stone-300 bg-white'
                    }`}
                  >
                    {isChecked && <Ionicons name="checkmark" size={10} color="#FFFFFF" />}
                  </View>
                </AppPressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}
