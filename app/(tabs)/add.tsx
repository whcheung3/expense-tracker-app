import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TextInput, ScrollView, Platform } from 'react-native';
import { AppPressable } from '@/components/AppPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '@/lib/app-store';
import { resolveHousehold } from '@/lib/household';
import { api } from '@/lib/api';
import { format, subDays } from 'date-fns';
import { router, useLocalSearchParams, useFocusEffect, useNavigation } from 'expo-router';
import { CATEGORY_META, getCardMetadata } from '@/lib/constants';
import { Header } from '@/components/Header';
import { UserAvatar } from '@/components/UserAvatar';
import { CreditCardMockup } from '@/components/CreditCardMockup';
import { toast } from '@/lib/toast-store';
import { CalendarPopover } from '@/components/CalendarPopover';
import { CategoryPickerModal } from '@/components/CategoryPickerModal';
import { SmartItemInput } from '@/components/SmartItemInput';
import { scrollToTop } from '@/lib/scroll-utils';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';  // kept for lastPaidBy only

export default function PayScreen() {
  const insets = useSafeAreaInsets();
  const { users, categories, accounts, transactions, isLoading, refreshAccounts, refreshCategories, addTransaction, updateTransactionInStore } = useAppStore();

  const params = useLocalSearchParams();
  const editId = params.editId as string | undefined;
  let navigation: any = null;
  try {
    navigation = useNavigation();
  } catch {}

  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [showCalendarPopover, setShowCalendarPopover] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [accountId, setAccountId] = useState('');
  const [hoveredAccountId, setHoveredAccountId] = useState<string | null>(null);

  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const [splitType, setSplitType] = useState<'even' | 'none' | 'custom'>('even');
  const [customOwed, setCustomOwed] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  // Tracks which editId the form fields were actually seeded from, so store
  // refreshes (new users/accounts array identities) never re-clobber what the
  // user has typed, and saving can never update a transaction whose data was
  // never loaded into the form.
  const populatedEditIdRef = useRef<string | null>(null);

  // Refresh reference data if needed and scroll to top on focus; reset form cleanly when navigating away
  useFocusEffect(
    React.useCallback(() => {
      if (accounts.length === 0) refreshAccounts();
      if (categories.length === 0) refreshCategories();
      scrollToTop(scrollViewRef);

      // Cleanup on tab switch / unfocus: discard any edit state so the next
      // visit starts as a blank new form.
      return () => {
        populatedEditIdRef.current = null;
        if (editId !== undefined) {
          try { navigation?.setParams?.({ editId: undefined } as never); } catch {}
          try { router.setParams({ editId: undefined } as any); } catch {}
        }

        setItem('');
        setAmount('');
        setCustomOwed('');
        setDate(format(new Date(), 'yyyy-MM-dd'));
        setSplitType('even');
        setCategoryId('');
        setPaidBy('');
        setAccountId('');
        setShowCalendarPopover(false);
        setShowCategoryModal(false);
      };
    }, [editId, navigation, refreshAccounts, refreshCategories])
  );

  const household = useMemo(() => resolveHousehold(users), [users]);

  const amountInputRef = useRef<TextInput>(null);
  const cardScrollRef = useRef<any>(null);
  const isDragging = useRef(false);
  const dragStartX = useRef(0);
  const dragScrollLeft = useRef(0);
  const hasDragged = useRef(false);

  const handleDragStart = (e: React.MouseEvent) => {
    isDragging.current = true;
    hasDragged.current = false;
    dragStartX.current = e.pageX;
    dragScrollLeft.current = cardScrollRef.current?.scrollLeft || 0;
    if (cardScrollRef.current) cardScrollRef.current.style.cursor = 'grabbing';
  };

  const handleDragMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    e.preventDefault();
    const dx = e.pageX - dragStartX.current;
    if (Math.abs(dx) > 3) hasDragged.current = true;
    if (cardScrollRef.current) {
      cardScrollRef.current.scrollLeft = dragScrollLeft.current - dx;
    }
  };

  const [measuredWidth, setMeasuredWidth] = useState<number>(105);
  const measureSpanRef = useRef<any>(null);

  // Category Drag-to-Scroll Refs & Handlers
  const catScrollRef = useRef<any>(null);
  const isCatDragging = useRef(false);
  const catDragStartX = useRef(0);
  const catDragScrollLeft = useRef(0);
  const hasCatDragged = useRef(false);

  const handleCatDragStart = (e: React.MouseEvent) => {
    isCatDragging.current = true;
    hasCatDragged.current = false;
    catDragStartX.current = e.pageX;
    catDragScrollLeft.current = catScrollRef.current?.scrollLeft || 0;
    if (catScrollRef.current) catScrollRef.current.style.cursor = 'grabbing';
  };

  const handleCatDragMove = (e: React.MouseEvent) => {
    if (!isCatDragging.current) return;
    e.preventDefault();
    const dx = e.pageX - catDragStartX.current;
    if (Math.abs(dx) > 3) hasCatDragged.current = true;
    if (catScrollRef.current) {
      catScrollRef.current.scrollLeft = catDragScrollLeft.current - dx;
    }
  };

  const handleCatDragEnd = () => {
    isCatDragging.current = false;
    if (catScrollRef.current) catScrollRef.current.style.cursor = 'grab';
  };

  const handleDragEnd = () => {
    isDragging.current = false;
    if (cardScrollRef.current) cardScrollRef.current.style.cursor = 'grab';
  };

  // Calculate exact pixel width for amount text so it is 100% centered
  const calculateAmountWidth = (val: string) => {
    if (!val) return 105; // width of placeholder "0.00"
    let width = 0;
    for (const char of val) {
      if (char === '.') width += 14;
      else if (char === '1') width += 20;
      else width += 28.5;
    }
    return Math.ceil(width) + 4;
  };

  useEffect(() => {
    if (Platform.OS === 'web' && measureSpanRef.current) {
      const w = measureSpanRef.current.offsetWidth || measureSpanRef.current.getBoundingClientRect().width;
      if (w > 0) setMeasuredWidth(Math.ceil(w) + 4);
    }
  }, [amount]);

  const handleAmountChange = (text: string) => {
    let clean = text.replace(/[^0-9.-]/g, '');
    const isNeg = clean.startsWith('-');
    clean = clean.replace(/-/g, '');
    if (isNeg) clean = '-' + clean;

    // Ensure only single decimal point
    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    // Restrict to maximum 2 decimal places (max 2dp)
    const validParts = clean.split('.');
    if (validParts.length === 2 && validParts[1].length > 2) {
      clean = validParts[0] + '.' + validParts[1].slice(0, 2);
    }
    setAmount(clean);
  };

  const handleCustomOwedChange = (text: string) => {
    let clean = text.replace(/[^0-9.-]/g, '');
    const isNeg = clean.startsWith('-');
    clean = clean.replace(/-/g, '');
    if (isNeg) clean = '-' + clean;

    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    const validParts = clean.split('.');
    if (validParts.length === 2 && validParts[1].length > 2) {
      clean = validParts[0] + '.' + validParts[1].slice(0, 2);
    }
    setCustomOwed(clean);
  };

  const availableAccounts = accounts.filter(a => !paidBy || a.user_id === paidBy);

  // Helper to pick Rachel as primary default user
  const getInitialDefaultUser = (allUsers: typeof users) => {
    return allUsers.find(u => u.name.toLowerCase().includes('rachel')) || allUsers[0];
  };

  // Helper to pick Grocery as default category
  const getInitialDefaultCategory = (allCats: typeof categories) => {
    return allCats.find(c => c.name.toLowerCase() === 'grocery') || allCats[0];
  };

  // Seed the form: load the transaction being edited, or apply smart defaults
  // (Rachel / her primary card / Grocery) on a new expense. Each editId is
  // seeded exactly once (populatedEditIdRef), and defaults never overwrite a
  // value the user already picked — so background refreshes of users/accounts
  // can't clobber in-progress input.
  useEffect(() => {
    if (editId) {
      if (populatedEditIdRef.current === editId) return;

      const applyTxn = (txn: (typeof transactions)[number]) => {
        setItem(txn.item);
        setAmount(txn.total_amount.toString());
        // txn.date is already a canonical 'yyyy-MM-dd' string; round-tripping it
        // through new Date() would parse as UTC midnight and shift the date back
        // one day in western timezones.
        setDate(txn.date.slice(0, 10));
        setCategoryId(txn.category_id);
        setPaidBy(txn.paid_by);
        setAccountId(txn.account_id);
        if (txn.owed_amount === 0) {
          setSplitType('none');
        } else if (txn.owed_amount === txn.total_amount / 2) {
          setSplitType('even');
        } else {
          setSplitType('custom');
          setCustomOwed(txn.owed_amount != null ? String(txn.owed_amount) : '');
        }
        populatedEditIdRef.current = editId;
      };

      const txn = transactions.find(t => t.id === editId);
      if (txn) {
        applyTxn(txn);
        return;
      }
      // Store still loading (e.g. right after a full reload) — this effect
      // re-runs once fetchInitialData lands.
      if (isLoading) return;

      // Transaction is outside the loaded month (e.g. mid-edit reload of an
      // older expense) — fetch it directly instead of leaving a "Save Changes"
      // form seeded with defaults that would overwrite the original.
      let cancelled = false;
      api.getTransactionById(editId)
        .then((fetched) => {
          if (cancelled) return;
          if (fetched) {
            applyTxn(fetched);
          } else {
            toast.error('Could not find the expense to edit');
            try { navigation?.setParams?.({ editId: undefined } as never); } catch {}
            try { router.setParams({ editId: undefined } as any); } catch {}
          }
        })
        .catch(() => {
          if (cancelled) return;
          toast.error('Could not load the expense to edit');
          try { navigation?.setParams?.({ editId: undefined } as never); } catch {}
          try { router.setParams({ editId: undefined } as any); } catch {}
        });
      return () => {
        cancelled = true;
      };
    }

    // New expense: fill defaults without overriding the user's current picks
    const rachel = getInitialDefaultUser(users);
    if (rachel) {
      setPaidBy(prev => prev || rachel.id);
      setAccountId(prev => {
        if (prev) return prev;
        const userAccounts = accounts
          .filter(a => a.user_id === rachel.id)
          .sort((a, b) => a.sort_order - b.sort_order);
        return userAccounts.length > 0 ? userAccounts[0].id : prev;
      });
    }
    setCategoryId(prev => {
      if (prev) return prev;
      const grocery = getInitialDefaultCategory(categories);
      return grocery ? grocery.id : prev;
    });
  }, [editId, users, accounts, categories, transactions, isLoading]);

  const applyDefaultCardForUser = (user: { id: string; name: string }) => {
    const userAccounts = accounts.filter(a => a.user_id === user.id);
    if (userAccounts.length === 0) return;

    // Pick the primary account (sort_order = 0 or lowest sort_order)
    const sorted = [...userAccounts].sort((a, b) => a.sort_order - b.sort_order);
    setAccountId(sorted[0].id);
  };

  const handlePaidByChange = (userId: string) => {
    setPaidBy(userId);
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;
    applyDefaultCardForUser(targetUser);
  };

  const handleSave = async () => {
    // Never update a transaction the form was not actually seeded from
    // (e.g. its data is still loading after a mid-edit reload).
    if (editId && populatedEditIdRef.current !== editId) {
      toast.error('Still loading the expense to edit — please wait a moment');
      return;
    }

    if (!item || !amount || !categoryId || !paidBy || !accountId) {
      toast.error('Please fill all required fields');
      return;
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount)) {
      toast.error('Please enter a valid amount');
      return;
    }

    let owedAmount: number | null = null;
    if (splitType === 'none') {
      owedAmount = 0;
    } else if (splitType === 'even') {
      owedAmount = numAmount / 2;
    } else if (splitType === 'custom') {
      const customNum = parseFloat(customOwed);
      if (isNaN(customNum) || (numAmount >= 0 && (customNum < 0 || customNum > numAmount))) {
        toast.error('Invalid custom split amount');
        return;
      }
      owedAmount = customNum;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        item,
        total_amount: numAmount,
        date,
        category_id: categoryId,
        paid_by: paidBy,
        account_id: accountId,
        owed_amount: owedAmount,
        notes: splitType === 'even' ? '50/50 Split' : splitType === 'none' ? 'Personal expense' : 'Custom split'
      };

      if (editId) {
        const updated = await api.updateTransaction(editId, payload);
        if (updated) updateTransactionInStore(editId, updated);
        toast.success('Expense updated successfully!');
      } else {
        const inserted = await api.insertTransaction(payload);
        if (inserted) addTransaction(inserted);
        toast.success('Expense recorded successfully!');
      }

      // Save smart defaults
      AsyncStorage.multiSet([
        ['lastPaidBy', paidBy],
        ['lastAccountId', accountId]
      ]).catch(() => { });

      setItem('');
      setAmount('');
      setCustomOwed('');

      // Redirect to Transactions; the blur cleanup discards any pending editId
      router.replace('/transactions');
    } catch (error: any) {
      toast.error(error.message || 'Failed to save expense');
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  // Formatted date string for user friendly display
  const formattedDisplayDate = useMemo(() => {
    try {
      return format(new Date(date + 'T12:00:00'), 'EEEE, MMMM d, yyyy');
    } catch {
      return date;
    }
  }, [date]);

  return (
    <View className="flex-1 bg-[#FAF8F5]" style={{ paddingTop: insets.top }}>
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        contentContainerClassName="px-4 sm:px-6 md:px-10 lg:px-12 py-3 sm:py-6 pb-32 w-full items-center"
        contentContainerStyle={{ paddingBottom: Math.max(120, insets.bottom + 80) }}
        showsVerticalScrollIndicator={false}
      >
        {/* Centered Main Form Column */}
        <View className="w-full max-w-[880px] mx-auto">

          {/* Top Header */}
          <Header
            title="Add Expense"
            subtitle="Record a shared household expense"
            showActions={false}
          />

          {/* Main Form Container Card */}
          <View className="bg-white rounded-3xl p-6 md:p-8 border border-stone-200/80 shadow-xs mb-8">

            {/* Amount Input Section (Plan A: Form-Aligned Standard) */}
            <View className="mb-6">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                How much was it?
              </Text>
              <View
                className="bg-stone-50 rounded-2xl px-4 h-[56px] min-h-[56px] max-h-[56px] border border-stone-200/80 hover:border-slate-400 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 focus-within:bg-white flex-row items-center justify-between transition-all duration-200 shadow-2xs focus-within:shadow-sm"
              >
                <View className="flex-row items-center flex-1 h-full min-w-0 mr-2">
                  <Text
                    className={`text-xl sm:text-2xl font-black mr-2 select-none transition-colors duration-150 shrink-0 ${
                      amount || isAmountFocused ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    $
                  </Text>
                  <TextInput
                    ref={amountInputRef as any}
                    testID="amount-input"
                    keyboardType="decimal-pad"
                    value={amount}
                    placeholder="0.00"
                    placeholderTextColor="#CBD5E1"
                    onChangeText={handleAmountChange}
                    onFocus={() => setIsAmountFocused(true)}
                    onBlur={() => setIsAmountFocused(false)}
                    className="flex-1 w-full h-full text-xl sm:text-2xl font-black text-slate-900 bg-transparent p-0"
                    {...(Platform.OS === 'web' ? { style: { outlineStyle: 'none' } as any } : {})}
                  />
                </View>

                {/* Right Side Compact Split Badge */}
                {amount !== '' && (
                  <View className="shrink-0 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    <Text className="text-xs font-bold text-emerald-700 whitespace-nowrap">
                      {splitType === 'even'
                        ? `$${(parseFloat(amount || '0') / 2).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} each`
                        : splitType === 'none'
                          ? 'Personal (0 owed)'
                          : `$${customOwed || '0.00'} owed`}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Description with Smart Auto-Complete */}
            <View className="mb-6 relative z-50" style={{ zIndex: 50 }}>
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                What was this for?
              </Text>
              <SmartItemInput
                value={item}
                onChangeText={setItem}
                onSelectSuggestion={(s) => {
                  if (s.category_id) {
                    setCategoryId(s.category_id);
                  }
                }}
              />
            </View>

            {/* Date Input */}
            <View className="mb-6 relative z-40">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                When did this happen?
              </Text>

              {/* Interactive Date Picker Container */}
              <AppPressable
                onPress={() => setShowCalendarPopover(!showCalendarPopover)}
                className={`bg-stone-50 rounded-2xl px-4 py-3.5 border transition-all flex-row items-center justify-between cursor-pointer w-full ${
                  showCalendarPopover ? 'border-slate-900 ring-2 ring-slate-900/10 bg-white' : 'border-stone-200/80 hover:border-slate-400'
                }`}
              >
                <View className="flex-row items-center flex-1">
                  <Ionicons name="calendar-outline" size={18} color="#0F172A" />
                  <View className="ml-3 flex-1">
                    <Text className="text-sm font-bold text-slate-900">
                      {formattedDisplayDate}
                    </Text>
                    <Text testID="selected-date" className="text-[10px] font-medium text-slate-400">
                      {date}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-down" size={16} color="#94A3B8" />
              </AppPressable>

              {/* Custom Tailwind Calendar Popover */}
              {showCalendarPopover && (
                <CalendarPopover
                  selectedDate={date}
                  onSelectDate={(newDate) => {
                    setDate(newDate);
                    setShowCalendarPopover(false);
                  }}
                  onClose={() => setShowCalendarPopover(false)}
                />
              )}
            </View>

            {/* Who Paid Selection */}
            <View className="mb-6">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Who paid for this?
              </Text>
              <View className="flex-row gap-3">
                {users.map((u) => {
                  const isSelected = paidBy === u.id;
                  return (
                    <AppPressable
                      key={u.id}
                      testID={`payer-${u.id}`}
                      onPress={() => handlePaidByChange(u.id)}
                      haptic="selection"
                      className={`flex-1 py-3 px-4 rounded-2xl border flex-row items-center transition-all ${isSelected
                          ? 'bg-slate-900 border-slate-900 shadow-xs'
                          : 'bg-stone-50 border-stone-200/80 hover:bg-stone-100'
                        }`}
                    >
                      <View className="flex-row items-center gap-2.5">
                        <UserAvatar
                          name={u.name}
                          variant={u.id === household.me?.id ? 'me' : 'partner'}
                        />
                        <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                          {u.name}
                        </Text>
                      </View>
                    </AppPressable>
                  );
                })}
              </View>
            </View>

            {/* Payment Account - Single Horizontal Scrollable Row without overflowing shadow */}
            <View className="mb-6">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Which card or account was used?
              </Text>

              {/* Horizontal Scrollable Row */}
              <ScrollView
                ref={cardScrollRef as any}
                horizontal
                decelerationRate="fast"
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="flex-row gap-3.5 px-1.5 py-1 pb-2.5"
                className="w-full"
              >
                {isLoading && availableAccounts.length === 0 ? (
                  <View className="py-6 w-full flex-row items-center justify-center gap-2">
                    <View className="w-5 h-5 border-2 border-stone-200 border-t-emerald-600 rounded-full" />
                    <Text className="text-xs font-semibold text-slate-400">Loading cards...</Text>
                  </View>
                ) : (
                  availableAccounts.map((acc) => {
                    const isSelected = accountId === acc.id;
                    const isHovered = hoveredAccountId === acc.id;
                    const paidUser = users.find(u => u.id === paidBy);
                    const cardMeta = getCardMetadata(acc, paidUser);
                    const scaleFactor = 156 / 430;

                    return (
                      <View
                        key={acc.id}
                        {...(Platform.OS === 'web' ? {
                          onMouseEnter: () => setHoveredAccountId(acc.id),
                          onMouseLeave: () => setHoveredAccountId(null),
                        } as any : {})}
                        className="relative flex-shrink-0"
                      >
                        <AppPressable
                          testID={`account-card-${acc.id}`}
                          onPress={() => { if (!hasDragged.current) setAccountId(acc.id); }}
                          className={`rounded-2xl transition-all relative overflow-hidden ${isSelected
                              ? 'scale-[1.02] opacity-100 ring-2 ring-slate-900/10'
                              : isHovered
                                ? 'scale-[1.01] opacity-75'
                                : 'opacity-35 hover:opacity-75'
                            }`}
                          style={{ width: 156, height: 98 }}
                        >
                          <View className="w-full h-full rounded-2xl overflow-hidden pointer-events-none relative">
                            {cardMeta ? (
                              <View
                                style={{
                                  width: 430,
                                  height: 272,
                                  transform: [{ scale: scaleFactor }],
                                  transformOrigin: 'top left',
                                } as any}
                              >
                                <CreditCardMockup
                                  card={cardMeta}
                                  cardholderName={paidUser?.name}
                                  width={430}
                                  height={272}
                                />
                              </View>
                            ) : (
                              <View className="w-full h-full bg-slate-900 p-3 justify-between">
                                <Text className="text-white font-bold text-xs">{acc.name}</Text>
                                <Text className="text-slate-400 text-[10px]">{acc.type}</Text>
                              </View>
                            )}

                            {/* Subtle white wash overlay on unselected cards for high contrast */}
                            {!isSelected && (
                              <View className="absolute inset-0 bg-white/25 pointer-events-none rounded-2xl" />
                            )}
                          </View>
                        </AppPressable>

                        {/* Card Name Label directly below card - Always readable */}
                        <View className="items-center mt-1.5 px-0.5 max-w-[156px]">
                          <Text
                            numberOfLines={1}
                            className={`text-[10.5px] text-center font-bold tracking-tight truncate transition-colors ${isSelected ? 'text-slate-900 font-extrabold' : 'text-slate-400'
                              }`}
                          >
                            {cardMeta?.cardName || acc.name}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>

            {/* Split Type Selector */}
            <View className="mb-6">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                How are you splitting it?
              </Text>
              <View className="flex-row gap-3">
                {[
                  { id: 'even', label: '50/50 Even Split', desc: 'Equal household balance' },
                  { id: 'none', label: 'Mine Only', desc: 'Personal expense' },
                  { id: 'custom', label: 'Custom Split', desc: 'Specific amount' },
                ].map((s) => {
                  const isSelected = splitType === s.id;
                  const isCustom = s.id === 'custom';
                  return (
                    <AppPressable
                      key={s.id}
                      testID={`split-${s.id}`}
                      onPress={() => setSplitType(s.id as any)}
                      haptic="selection"
                      className={`flex-1 px-3 sm:px-4 py-3 rounded-2xl border transition-all flex-row items-center justify-between min-h-[64px] cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 border-slate-900 shadow-xs'
                          : 'bg-stone-50 border-stone-200/80 hover:bg-stone-100'
                      }`}
                    >
                      <View className="flex-1 mr-1 sm:mr-2">
                        <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-800'}`}>
                          {s.label}
                        </Text>
                        {/* Caption is always preserved even when selected */}
                        <Text className={`text-[10px] mt-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                          {s.desc}
                        </Text>
                      </View>

                      {/* Desktop Only Inline Amount Input */}
                      {isCustom && isSelected && (
                        <View className="hidden sm:flex flex-row items-center bg-white/15 rounded-xl px-2.5 py-1.5 border border-white/25 w-24">
                          <Text className="text-xs font-bold text-slate-300 mr-1">$</Text>
                          <TextInput
                            testID="custom-split-input"
                            keyboardType="decimal-pad"
                            className="w-full bg-transparent text-xs font-bold text-white"
                            placeholder="0.00"
                            placeholderTextColor="#94A3B8"
                            value={customOwed}
                            onChangeText={handleCustomOwedChange}
                            autoFocus
                            {...(Platform.OS === 'web' ? { style: { outlineStyle: 'none' } as any } : {})}
                          />
                        </View>
                      )}
                    </AppPressable>
                  );
                })}
              </View>

              {/* Mobile Dedicated Custom Split Amount Banner */}
              {splitType === 'custom' && (
                <View className="flex sm:hidden mt-3 bg-slate-900 rounded-2xl p-3.5 border border-slate-800 flex-row items-center justify-between shadow-xs">
                  <View className="flex-1 mr-3">
                    <Text className="text-xs font-bold text-white">
                      Partner's Owed Share
                    </Text>
                    <Text className="text-[10px] text-slate-400 mt-0.5">
                      Enter the custom amount to split
                    </Text>
                  </View>

                  <View className="flex flex-row items-center bg-white/15 rounded-xl px-3 py-2 border border-white/25 w-32">
                    <Text className="text-sm font-bold text-slate-300 mr-1">$</Text>
                    <TextInput
                      testID="custom-split-input-mobile"
                      keyboardType="decimal-pad"
                      className="w-full bg-transparent text-sm font-bold text-white font-bold"
                      placeholder="0.00"
                      placeholderTextColor="#94A3B8"
                      value={customOwed}
                      onChangeText={handleCustomOwedChange}
                      autoFocus
                      {...(Platform.OS === 'web' ? { style: { outlineStyle: 'none' } as any } : {})}
                    />
                  </View>
                </View>
              )}
            </View>

            {/* Category Selector Pills (Strictly Single Row: Grocery, Lunch, Dinner, Entertainment, Snack, Gas + All Categories (19)) */}
            <View className="mb-8">
              <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                What category fits best?
              </Text>

              {/* Category Picker Modal */}
              <CategoryPickerModal
                visible={showCategoryModal}
                categories={categories}
                selectedCategoryId={categoryId}
                onSelectCategory={(id) => setCategoryId(id)}
                onClose={() => setShowCategoryModal(false)}
              />

              {/* Single Row Horizontal Container */}
              <ScrollView
                ref={catScrollRef as any}
                horizontal
                decelerationRate="fast"
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="flex-row items-center gap-2 px-1 py-1 pb-2"
                className="w-full"
              >
                {isLoading && categories.length === 0 ? (
                  <View className="py-3 w-full flex-row items-center justify-center gap-2">
                    <View className="w-5 h-5 border-2 border-stone-200 border-t-emerald-600 rounded-full" />
                    <Text className="text-xs font-semibold text-slate-400">Loading categories...</Text>
                  </View>
                ) : (() => {
                  // Fixed 6 prominent categories in requested order
                  const fixedNames = ['Grocery', 'Lunch', 'Dinner', 'Entertainment', 'Snack', 'Gas'];
                  const prominentCats = fixedNames
                    .map((name) => categories.find((c) => c.name.toLowerCase() === name.toLowerCase()))
                    .filter(Boolean) as typeof categories;

                  // If active category is outside these 6, include it as an active chip
                  const activeCat = categories.find((c) => c.id === categoryId);
                  const displayCats = activeCat && !prominentCats.some((c) => c.id === activeCat.id)
                    ? [activeCat, ...prominentCats]
                    : prominentCats;

                  return (
                    <>
                      {displayCats.map((c) => {
                        const isSelected = categoryId === c.id;
                        const meta = CATEGORY_META[c.name] || CATEGORY_META['Other'];
                        return (
                          <AppPressable
                            key={c.id}
                            testID={`category-pill-${c.id}`}
                            onPress={() => { if (!hasCatDragged.current) setCategoryId(c.id); }}
                            haptic="selection"
                            className={`flex-shrink-0 px-3.5 py-2.5 rounded-2xl border flex-row items-center gap-1.5 transition-all ${isSelected
                                ? 'bg-slate-900 border-slate-900 shadow-xs'
                                : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                              }`}
                          >
                            <Ionicons
                              name={meta.icon as any}
                              size={14}
                              color={isSelected ? '#FFFFFF' : meta.color}
                            />
                            <Text
                              className={`text-xs font-semibold ${isSelected ? 'text-white font-bold' : 'text-slate-700'
                                }`}
                            >
                              {c.name}
                            </Text>
                          </AppPressable>
                        );
                      })}

                      {/* Combined Single All Categories (19) Action Button */}
                      <AppPressable
                        onPress={() => { if (!hasCatDragged.current) setShowCategoryModal(true); }}
                        haptic="selection"
                        className="flex-shrink-0 px-3.5 py-2.5 rounded-2xl border border-dashed border-stone-300 bg-stone-50/90 hover:bg-stone-100 hover:border-slate-400 flex-row items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                      >
                        <Ionicons name="apps-outline" size={13} color="#64748B" />
                        <Text className="text-xs font-bold text-slate-600">All Categories ({categories.length || 19})</Text>
                      </AppPressable>
                    </>
                  );
                })()}
              </ScrollView>
            </View>

            {/* Submit CTA Button */}
            <AppPressable
              testID="save-expense"
              onPress={handleSave}
              disabled={isSubmitting}
              haptic="medium"
              className={`w-full py-4 rounded-full flex-row items-center justify-center gap-2 shadow-md transition-all ${isSubmitting ? 'bg-stone-300' : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800'
                }`}
            >
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              <Text className="text-white font-bold text-sm">
                {isSubmitting ? 'Processing...' : editId ? 'Save Changes' : 'Save Expense'}
              </Text>
            </AppPressable>

          </View>

        </View>
      </ScrollView>
    </View>
  );
}
