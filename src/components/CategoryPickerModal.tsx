import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, Modal, ScrollView } from 'react-native';
import { AppPressable } from './AppPressable';
import { Category } from '../lib/types';
import { CATEGORY_META } from '../lib/constants';
import { Ionicons } from '@expo/vector-icons';

interface CategoryPickerModalProps {
  visible: boolean;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  onClose: () => void;
}

interface CategoryGroup {
  name: string;
  icon: string;
  categoryNames: string[];
}

export const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    name: 'Food & Dining',
    icon: 'restaurant-outline',
    categoryNames: ['Grocery', 'Dinner', 'Lunch', 'Snack'],
  },
  {
    name: 'Home & Utilities',
    icon: 'home-outline',
    categoryNames: ['Condo', 'Hydro & Water', 'Home', 'Phone'],
  },
  {
    name: 'Transport & Travel',
    icon: 'car-outline',
    categoryNames: ['Transport', 'Gas', 'Car', 'Travel'],
  },
  {
    name: 'Shopping & Lifestyle',
    icon: 'bag-handle-outline',
    categoryNames: ['Clothes', 'Cosmetics', 'Electronic', 'Entertainment', 'Membership'],
  },
  {
    name: 'Financial & Other',
    icon: 'card-outline',
    categoryNames: ['Bank', 'Other'],
  },
];

export const FREQUENT_CATEGORY_NAMES = [
  'Grocery',
  'Lunch',
  'Dinner',
  'Entertainment',
  'Snack',
  'Gas',
];

export function CategoryPickerModal({
  visible,
  categories,
  selectedCategoryId,
  onSelectCategory,
  onClose,
}: CategoryPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // Filter categories based on search
  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return CATEGORY_GROUPS.map((group) => {
      const groupCategories = categories.filter((c) => {
        const matchesGroup = group.categoryNames.includes(c.name);
        const matchesQuery = !query || c.name.toLowerCase().includes(query);
        return matchesGroup && matchesQuery;
      });

      return {
        ...group,
        categories: groupCategories,
      };
    }).filter((g) => g.categories.length > 0);
  }, [categories, searchQuery]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 items-center justify-center p-4 relative">
        {/* Click outside to dismiss backdrop */}
        <AppPressable
          testID="category-picker-backdrop"
          onPress={onClose}
          className="absolute inset-0 z-0 cursor-default"
        />

        <View className="bg-[#FAF8F5] rounded-3xl p-6 w-full max-w-[620px] max-h-[85vh] shadow-2xl border border-stone-200 flex-col z-10">
          
          {/* Header */}
          <View className="flex-row justify-between items-center pb-4 mb-3 border-b border-stone-200">
            <View>
              <Text className="text-lg font-black text-slate-900 tracking-tight">
                All Categories
              </Text>
              <Text className="text-xs text-slate-500">
                Select a category or search below
              </Text>
            </View>

            <AppPressable
              testID="category-picker-close"
              onPress={onClose}
              className="w-8 h-8 rounded-full bg-stone-200/60 hover:bg-stone-300 items-center justify-center transition-all"
            >
              <Ionicons name="close" size={18} color="#475569" />
            </AppPressable>
          </View>

          {/* Search Filter Input */}
          <View className="bg-white rounded-2xl px-3.5 py-2.5 border border-stone-200/80 flex-row items-center mb-4 shadow-2xs focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10">
            <Ionicons name="search" size={16} color="#94A3B8" />
            <TextInput
              className="flex-1 text-xs font-semibold text-slate-900 ml-2.5 py-0"
              placeholder="Search categories (e.g. Dinner, Grocery, Phone)..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
              style={{ outlineStyle: 'none' } as any}
            />
            {searchQuery !== '' && (
              <AppPressable testID="category-picker-clear-search" onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color="#94A3B8" />
              </AppPressable>
            )}
          </View>

          {/* Grouped Category List */}
          <ScrollView className="flex-1 -mx-2 px-2" showsVerticalScrollIndicator={false}>
            {filteredGroups.length === 0 ? (
              <View className="py-12 items-center justify-center">
                <Ionicons name="search-outline" size={28} color="#CBD5E1" />
                <Text className="text-xs font-bold text-slate-500 mt-2">
                  No category matches "{searchQuery}"
                </Text>
              </View>
            ) : (
              filteredGroups.map((group) => (
                <View key={group.name} className="mb-5">
                  {/* Group Label */}
                  <View className="flex-row items-center gap-1.5 mb-2.5">
                    <Ionicons name={group.icon as any} size={14} color="#64748B" />
                    <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      {group.name}
                    </Text>
                  </View>

                  {/* Group Pills */}
                  <View className="flex-row flex-wrap gap-2">
                    {group.categories.map((c) => {
                      const isSelected = selectedCategoryId === c.id;
                      const meta = CATEGORY_META[c.name] || CATEGORY_META['Other'];

                      return (
                        <AppPressable
                          key={c.id}
                          testID={`category-option-${c.id}`}
                          onPress={() => {
                            onSelectCategory(c.id);
                            onClose();
                          }}
                          className={`px-3.5 py-2.5 rounded-2xl border flex-row items-center gap-2 transition-all ${
                            isSelected
                              ? 'bg-slate-900 border-slate-900 shadow-xs'
                              : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                          }`}
                        >
                          <View
                            className="w-6 h-6 rounded-lg items-center justify-center"
                            style={{ backgroundColor: isSelected ? '#1E293B' : meta.bg }}
                          >
                            <Ionicons
                              name={meta.icon as any}
                              size={13}
                              color={isSelected ? '#FFFFFF' : meta.color}
                            />
                          </View>
                          <Text
                            className={`text-xs font-semibold ${
                              isSelected ? 'text-white font-bold' : 'text-slate-700'
                            }`}
                          >
                            {c.name}
                          </Text>
                          {isSelected && (
                            <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                          )}
                        </AppPressable>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
