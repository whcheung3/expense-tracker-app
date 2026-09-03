import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal, useWindowDimensions, Platform } from 'react-native';
import { AppPressable } from '@/components/AppPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/lib/app-store';
import { CardMetadata, getCardMetadata } from '@/lib/constants';
import { Header } from '@/components/Header';
import { CreditCardMockup } from '@/components/CreditCardMockup';
import { UserAvatar } from '@/components/UserAvatar';
import { api } from '@/lib/api';
import { Account, User } from '@/lib/types';
import { Household, resolveHousehold } from '@/lib/household';
import { toast } from '@/lib/toast-store';
import { scrollToTop } from '@/lib/scroll-utils';

/**
 * Builds the visual card stack for a user directly from their DB accounts.
 *
 * DB convention: sort_order = 0 is the primary/default account.
 * Visual convention: the LAST entry is the front-most (lowest) card in the
 * Apple Wallet stack. So accounts are sorted by sort_order DESCENDING.
 */
function buildStackForUser(user: User | undefined, accounts: Account[], household: Household) {
  if (!user) {
    return {
      cardIds: [] as string[],
      accountIdByCardId: {} as Record<string, string>,
      metadataByCardId: {} as Record<string, CardMetadata>,
    };
  }

  const userAccounts = accounts
    .filter(a => a.user_id === user.id)
    // Tie-break by name so a shared sort_order does not shuffle the stack between fetches
    .sort((a, b) => b.sort_order - a.sort_order || a.name.localeCompare(b.name));

  const cardIds: string[] = [];
  const accountIdByCardId: Record<string, string> = {};
  const metadataByCardId: Record<string, CardMetadata> = {};

  for (const acc of userAccounts) {
    const meta = getCardMetadata(acc, user);
    cardIds.push(acc.id);
    accountIdByCardId[acc.id] = acc.id;
    metadataByCardId[acc.id] = meta;
  }

  return { cardIds, accountIdByCardId, metadataByCardId };
}

import { useFocusEffect } from 'expo-router';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const { users, accounts, isLoading, fetchInitialData, refreshAccounts, updateAccountOrder } = useAppStore();

  // Ensure initial data is loaded
  useEffect(() => {
    if (users.length === 0 || accounts.length === 0) {
      fetchInitialData();
    }
  }, []);

  // Silent background refresh if needed and scroll-to-top on tab switch / focus
  useFocusEffect(
    useCallback(() => {
      if (accounts.length === 0) refreshAccounts();
      scrollToTop(scrollViewRef);
    }, [accounts.length, refreshAccounts])
  );

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  // Form state for adding a new card
  const [newCardName, setNewCardName] = useState('');
  const [newCardUserId, setNewCardUserId] = useState<string>('');
  const [newCardType, setNewCardType] = useState<'credit' | 'debit' | 'cash'>('credit');

  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  // Dragging state
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const dragStartY = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  const household = useMemo(() => resolveHousehold(users), [users]);
  useEffect(() => {
    if (selectedUserId) return;
    const rachelUser = users.find(u => u.name.toLowerCase().includes('ra') || u.name.toLowerCase().includes('rachel'));
    if (rachelUser) {
      setSelectedUserId(rachelUser.id);
    } else if (household.partner) {
      setSelectedUserId(household.partner.id);
    } else if (household.me) {
      setSelectedUserId(household.me.id);
    }
  }, [household, users, selectedUserId]);

  const selectedUserObj = useMemo(
    () => users.find(u => u.id === selectedUserId),
    [users, selectedUserId]
  );

  const { cardIds: activeStack, accountIdByCardId, metadataByCardId } = useMemo(
    () => buildStackForUser(selectedUserObj, accounts, household),
    [selectedUserObj, accounts, household]
  );

  const allCardsMap = metadataByCardId;

  const [userStackOrder, setUserStackOrder] = useState<{ userId: string; stack: string[] } | null>(null);

  // Synchronous resolution: instantly switches when selectedUserId changes (no 0.3s blank flash)
  const displayStack = (userStackOrder?.userId === selectedUserId && userStackOrder.stack.length === activeStack.length)
    ? userStackOrder.stack
    : activeStack;

  const persistOrder = useCallback(async (newStack: string[]) => {
    if (!selectedUserObj) return;
    // In newStack, the last item is visual front (sort_order = 0).
    // Reversing gives [front, ..., back] -> [sort_order 0, 1, 2, ...]
    const accountIds = [...newStack]
      .reverse()
      .map(cardId => accountIdByCardId[cardId])
      .filter(Boolean);
    if (accountIds.length > 0) {
      // 1. Optimistically update local Zustand store immediately (0 network requests)
      updateAccountOrder(accountIds);

      // 2. Only send DB updates for accounts whose sort_order actually changed (1-2 parallel PATCH calls)
      try {
        await api.batchUpdateAccountOrder(accountIds, accounts);
      } catch (e) {
        console.error('Failed to persist card order:', e);
      }
    }
  }, [selectedUserObj, accountIdByCardId, accounts, updateAccountOrder]);

  const bringCardToFront = useCallback((cardId: string) => {
    if (isEditMode) return;
    const currentList = [...displayStack];
    const index = currentList.indexOf(cardId);
    if (index === -1 || index === currentList.length - 1) return;

    currentList.splice(index, 1);
    currentList.push(cardId);

    setUserStackOrder({ userId: selectedUserId || '', stack: currentList });
    persistOrder(currentList);
  }, [isEditMode, displayStack, selectedUserId, persistOrder]);

  const removeCard = async (cardId: string) => {
    const accountId = accountIdByCardId[cardId] || cardId;
    try {
      await api.deleteAccount(accountId);
      toast.success('Card removed from wallet');
      await fetchInitialData();
    } catch (e: any) {
      toast.error('Failed to remove card: ' + (e.message || 'Unknown error'));
    }
  };

  const handleAddNewCard = async () => {
    if (!newCardName.trim()) {
      toast.error('Please enter a card name');
      return;
    }
    const targetUserId = newCardUserId || selectedUserId || users[0]?.id;
    if (!targetUserId) {
      toast.error('Please select a cardholder');
      return;
    }

    try {
      const userAccounts = accounts.filter(a => a.user_id === targetUserId);
      await api.insertAccount({
        user_id: targetUserId,
        name: newCardName.trim(),
        type: newCardType,
        sort_order: userAccounts.length,
      });
      // Switch to the cardholder tab immediately so the newly added card is visible
      setSelectedUserId(targetUserId);
      setNewCardName('');
      setShowAddModal(false);
      toast.success('Card added to wallet');
      await fetchInitialData();
    } catch (e: any) {
      toast.error('Failed to add card: ' + (e.message || 'Unknown error'));
    }
  };

  const handleMouseDown = (e: any, cardId: string, index: number) => {
    if (isEditMode || Platform.OS !== 'web') return;
    const clientY = e.clientY || e.pageY || 0;
    dragStartY.current = clientY;
    isDraggingRef.current = false;
    setDraggingCardId(cardId);
    setDragOffsetY(0);

    const handleMouseMove = (moveEvent: any) => {
      const currentY = moveEvent.clientY || moveEvent.pageY || 0;
      const deltaY = currentY - dragStartY.current;

      if (Math.abs(deltaY) > 6) {
        isDraggingRef.current = true;
      }
      setDragOffsetY(deltaY);
    };

    const handleMouseUp = (upEvent: any) => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);

      const endY = upEvent.clientY || upEvent.pageY || 0;
      const deltaY = endY - dragStartY.current;

      if (!isDraggingRef.current || Math.abs(deltaY) < 8) {
        bringCardToFront(cardId);
      } else {
        const slotShift = Math.round(deltaY / 62);
        if (slotShift !== 0) {
          const currentList = [...displayStack];
          const currIdx = currentList.indexOf(cardId);
          if (currIdx !== -1) {
            let targetIdx = currIdx + slotShift;
            if (targetIdx < 0) targetIdx = 0;
            if (targetIdx >= currentList.length) targetIdx = currentList.length - 1;

            if (targetIdx !== currIdx) {
              currentList.splice(currIdx, 1);
              currentList.splice(targetIdx, 0, cardId);

              setUserStackOrder({ userId: selectedUserId || '', stack: currentList });
              persistOrder(currentList);
            }
          }
        }
      }

      setDraggingCardId(null);
      setDragOffsetY(0);
      isDraggingRef.current = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const { width: windowWidth } = useWindowDimensions();
  const isDesktop = windowWidth >= 640;
  // Account for container px-6 padding (48px) + 4px safety buffer on mobile
  const cardWidth = isDesktop ? 430 : Math.min(windowWidth - 52, 430);
  const cardHeight = Math.round(cardWidth * (272 / 430));
  const stackStep = isDesktop ? 62 : Math.max(38, Math.round(cardHeight * 0.22));

  const frontMostCardId = displayStack[displayStack.length - 1];
  const frontMostCard = allCardsMap[frontMostCardId];

  return (
    <View className="flex-1 bg-[#FAF8F5]" style={{ paddingTop: insets.top }}>
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        contentContainerClassName="px-4 sm:px-6 md:px-10 lg:px-12 py-3 sm:py-6 pb-32 w-full items-center"
        contentContainerStyle={{ paddingBottom: Math.max(120, insets.bottom + 80) }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-[900px] mx-auto items-center sm:items-stretch">

          <View className="mb-4 w-full">
            <Header
              title="Wallet"
              subtitle="View cards & payment accounts"
              showActions={false}
            />
          </View>

          {/* Separate Standalone User Switcher Buttons (Exact equal width for Rachel and Sam) */}
          <View className="flex-row items-center justify-center sm:justify-start gap-3 mb-6 w-full">
            {users.map((u) => {
              const isSelected = selectedUserId === u.id;
              const isMe = u.id === household.me?.id;
              return (
                <AppPressable
                  key={u.id}
                  onPress={() => setSelectedUserId(u.id)}
                  haptic="selection"
                  className={`w-36 sm:w-40 py-2.5 rounded-2xl flex-row items-center justify-center gap-2 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 border-slate-900 shadow-xs'
                      : 'bg-white border-stone-200/80 hover:bg-stone-50 hover:border-stone-300'
                  }`}
                >
                  <UserAvatar name={u.name} variant={isMe ? 'me' : 'partner'} size={20} />
                  <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                    {u.name}'s Wallet
                  </Text>
                </AppPressable>
              );
            })}
          </View>

          {/* Dedicated Spacious Primary Payment Card Banner */}
          <View className="mb-8 w-full">
            {isLoading ? (
              <View className="w-full bg-white rounded-3xl p-5 border border-stone-200/80 shadow-xs flex-row items-center justify-center gap-3">
                <View className="w-5 h-5 border-2 border-stone-200 border-t-emerald-600 rounded-full animate-spin" />
                <Text className="text-xs font-semibold text-slate-400">Loading wallet...</Text>
              </View>
            ) : frontMostCard ? (
              <View className="w-full bg-white rounded-3xl p-4 md:p-5 border border-stone-200/80 shadow-xs flex-row items-center justify-between">
                <View className="flex-row items-center gap-3.5 flex-1 pr-3">
                  <View className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 items-center justify-center">
                    <Ionicons name="checkmark-circle" size={22} color="#059669" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Primary Payment Card
                    </Text>
                    <Text
                      testID="wallet-primary-card-name"
                      className="text-sm md:text-base font-bold text-slate-900 mt-0.5"
                    >
                      {frontMostCard.cardName}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          <View className="items-center w-full py-2">
            {isLoading ? (
              <View className="py-20 items-center justify-center">
                <View className="w-8 h-8 border-3 border-stone-200 border-t-emerald-600 rounded-full animate-spin mb-3" />
                <Text className="text-xs font-semibold text-slate-400">Loading cards...</Text>
              </View>
            ) : displayStack.length === 0 ? (
              <View className="py-20 items-center justify-center bg-white rounded-3xl p-8 border border-stone-200/80 w-full max-w-[430px]">
                <Ionicons name="card-outline" size={32} color="#94A3B8" />
                <Text className="text-sm font-bold text-slate-800 mt-2 mb-1">No payment cards found</Text>
              </View>
            ) : (
              <View
                testID="wallet-card-stack"
                className="relative items-center"
                style={{
                  width: cardWidth,
                  maxWidth: '100%',
                  minHeight: (displayStack.length - 1) * stackStep + cardHeight + 20,
                }}
              >
              {displayStack.map((cardId, index) => {
                const card = allCardsMap[cardId];
                if (!card) return null;

                const isHovered = hoveredCardId === cardId;
                const isDragging = draggingCardId === cardId;

                const topOffset = index * stackStep;
                const currentY = isDragging ? topOffset + dragOffsetY : topOffset;

                return (
                  <View
                    key={cardId}
                    testID={`wallet-card-${cardId}`}
                    className="absolute left-0 select-none items-center"
                    style={{
                      top: currentY,
                      width: cardWidth,
                      zIndex: isDragging ? 999 : index + 10,
                      transform: [
                        { translateY: isHovered && !isDragging && !isEditMode ? -14 : 0 },
                        { scale: isDragging ? 1.03 : 1 },
                      ],
                      cursor: isEditMode ? 'default' : isDragging ? 'grabbing' : 'grab',
                      transition: isDragging ? 'none' : 'top 0.25s ease-out, transform 0.2s ease-out',
                    } as any}
                    {...(Platform.OS === 'web' && !isEditMode ? {
                      onMouseDown: (e: any) => handleMouseDown(e, cardId, index),
                      onMouseEnter: () => setHoveredCardId(cardId),
                      onMouseLeave: () => setHoveredCardId(null),
                    } as any : {})}
                  >
                    <TouchableOpacity
                      activeOpacity={isEditMode ? 1 : 0.95}
                      onPress={() => {
                        if (!isEditMode && Platform.OS !== 'web') bringCardToFront(cardId);
                      }}
                      className={`rounded-3xl shadow-xl transition-shadow items-center ${isDragging ? 'shadow-2xl opacity-95' : ''}`}
                      style={{ width: cardWidth, height: cardHeight }}
                    >
                      <CreditCardMockup
                        card={card}
                        cardholderName={selectedUserObj?.name}
                        width={cardWidth}
                        height={cardHeight}
                      />
                    </TouchableOpacity>
                  </View>
                );
              })}
              </View>
            )}

          </View>

        </View>
      </ScrollView>

      {/* Add New Card Modal — Aligned to DB accounts table */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <View className="flex-1 bg-black/50 items-center justify-center p-4">
          <View className="bg-white rounded-3xl p-6 w-full max-w-[420px] shadow-2xl border border-stone-200">
            <View className="flex-row justify-between items-center mb-4 pb-3 border-b border-stone-100">
              <View>
                <Text className="text-lg font-bold text-slate-900">Add New Card</Text>
                <Text className="text-xs text-slate-400">Card will be added to DB accounts</Text>
              </View>
              <AppPressable onPress={() => setShowAddModal(false)}>
                <Ionicons name="close-circle-outline" size={24} color="#94A3B8" />
              </AppPressable>
            </View>

            {/* Cardholder Selector */}
            <View className="mb-4">
              <Text className="text-xs font-bold text-slate-700 mb-1.5">Cardholder</Text>
              <View className="flex-row gap-2">
                {users.map((u) => {
                  const isSelected = (newCardUserId || selectedUserId) === u.id;
                  const isMe = u.id === household.me?.id;
                  return (
                    <AppPressable
                      key={u.id}
                      onPress={() => setNewCardUserId(u.id)}
                      haptic="selection"
                      className={`flex-1 py-2.5 px-3 rounded-2xl border flex-row items-center justify-center gap-2 transition-all ${isSelected
                        ? 'bg-slate-900 border-slate-900 shadow-xs'
                        : 'bg-stone-50 border-stone-200 hover:bg-stone-100'
                        }`}
                    >
                      <UserAvatar name={u.name} variant={isMe ? 'me' : 'partner'} size={18} />
                      <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                        {u.name}
                      </Text>
                    </AppPressable>
                  );
                })}
              </View>
            </View>

            {/* Card Name */}
            <View className="mb-4">
              <Text className="text-xs font-bold text-slate-700 mb-1.5">Card Name</Text>
              <TextInput
                className="bg-stone-50 border border-stone-200 rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                placeholder="e.g. TD Aeroplan Visa, Amex Cobalt, BMO CashBack"
                placeholderTextColor="#94A3B8"
                value={newCardName}
                onChangeText={setNewCardName}
                style={{ outlineStyle: 'none' } as any}
              />
            </View>

            {/* Account Type Selector */}
            <View className="mb-6">
              <Text className="text-xs font-bold text-slate-700 mb-1.5">Account Type</Text>
              <View className="flex-row gap-2">
                {(['credit', 'debit'] as const).map((type) => {
                  const isSelected = newCardType === type;
                  return (
                    <AppPressable
                      key={type}
                      onPress={() => setNewCardType(type)}
                      haptic="selection"
                      className={`flex-1 py-2 rounded-xl border items-center justify-center ${isSelected
                        ? 'bg-slate-900 border-slate-900'
                        : 'bg-stone-50 border-stone-200 hover:bg-stone-100'
                        }`}
                    >
                      <Text className={`text-xs font-bold capitalize ${isSelected ? 'text-white' : 'text-slate-600'}`}>
                        {type}
                      </Text>
                    </AppPressable>
                  );
                })}
              </View>
            </View>

            {/* Submit CTA */}
            <AppPressable
              onPress={handleAddNewCard}
              className="w-full py-3.5 rounded-full bg-slate-900 hover:bg-slate-800 items-center justify-center shadow-sm"
            >
              <Text className="text-white font-bold text-sm">Add Card to Wallet</Text>
            </AppPressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
