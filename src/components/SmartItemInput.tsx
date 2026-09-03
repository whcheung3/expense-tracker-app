import React, { useState, useRef, useEffect, useMemo } from 'react';
import { View, Text, TextInput, Platform } from 'react-native';
import { AppPressable } from './AppPressable';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '../lib/app-store';
import { MerchantSuggestion } from '../lib/types';
import { CATEGORY_META } from '../lib/constants';

interface SmartItemInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSelectSuggestion?: (suggestion: MerchantSuggestion) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onBlur?: () => void;
  onKeyDown?: (e: any) => void;
  variant?: 'form' | 'table';
  inputClassName?: string;
}

export function SmartItemInput({
  value,
  onChangeText,
  onSelectSuggestion,
  placeholder = 'e.g. Costco Run, Hydro Bill, Condo Rent, Sushi Dinner',
  autoFocus = false,
  onBlur,
  onKeyDown,
  variant = 'form',
  inputClassName = '',
}: SmartItemInputProps) {
  const { categories, getMatchingSuggestions } = useAppStore();
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<any>(null);
  const inputRef = useRef<any>(null);

  // Map categoryId -> Category object
  const categoryMap = useMemo(() => {
    const map = new Map<string, typeof categories[0]>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  // Query matching suggestions from history
  const suggestions = useMemo(() => {
    return getMatchingSuggestions(value);
  }, [value, getMatchingSuggestions]);

  // Click outside to close (Web only)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && typeof containerRef.current.contains === 'function' && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (s: MerchantSuggestion) => {
    onChangeText(s.item);
    if (onSelectSuggestion) {
      onSelectSuggestion(s);
    }
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleCustomKeyDown = (e: any) => {
    if (isOpen && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
        return;
      } else if (e.key === 'Enter' && highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        e.preventDefault();
        handleSelect(suggestions[highlightedIndex]);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
        return;
      }
    }

    if (onKeyDown) {
      onKeyDown(e);
    }
  };

  // ================= WEB RENDER =================
  if (Platform.OS === 'web') {
    if (variant === 'table') {
      return (
        <div ref={containerRef} className="relative w-full">
          <input
            ref={inputRef}
            type="text"
            data-testid="smart-item-input"
            value={value || ''}
            placeholder={placeholder}
            autoFocus={autoFocus}
            onChange={(e) => {
              onChangeText(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(-1);
            }}
            onFocus={() => {
              setIsOpen(true);
            }}
            onBlur={() => {
              setTimeout(() => {
                if (onBlur) onBlur();
              }, 180);
            }}
            onKeyDown={handleCustomKeyDown}
            className={`w-full px-2.5 py-1 text-xs font-semibold text-slate-800 bg-transparent rounded-lg border border-transparent hover:border-stone-300 focus:border-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800/10 focus:outline-none transition-all ${inputClassName}`}
          />

          {/* Floating Dropdown for Table */}
          {isOpen && suggestions.length > 0 && (
            <div className="absolute left-0 top-full mt-1.5 z-50 min-w-[280px] max-w-[340px] bg-white rounded-2xl border border-stone-200/90 shadow-2xl overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-1.5 border-b border-stone-100 flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Previous Records
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {suggestions.length} suggestions
                </span>
              </div>

              <div className="max-h-56 overflow-y-auto py-1">
                {suggestions.map((s, idx) => {
                  const cat = s.category_id ? categoryMap.get(s.category_id) : null;
                  const meta = cat ? CATEGORY_META[cat.name] || CATEGORY_META['Other'] : null;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <button
                      key={`${s.item}-${idx}`}
                      type="button"
                      data-testid={`smart-suggestion-${idx}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(s);
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isHighlighted ? 'bg-slate-900 text-white' : 'hover:bg-stone-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Ionicons
                          name="time-outline"
                          size={14}
                          color={isHighlighted ? '#94A3B8' : '#94A3B8'}
                        />
                        <span
                          data-testid="smart-suggestion-name"
                          className={`text-xs font-bold truncate ${isHighlighted ? 'text-white' : 'text-slate-800'}`}
                        >
                          {s.item}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {cat && meta && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              isHighlighted ? 'bg-white/20 text-white' : ''
                            }`}
                            style={
                              !isHighlighted
                                ? { backgroundColor: meta.bg, color: meta.color }
                                : undefined
                            }
                          >
                            <Ionicons
                              name={(meta.icon || 'grid-outline') as any}
                              size={10}
                              color={isHighlighted ? '#FFFFFF' : meta.color}
                            />
                            <span>{cat.name}</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Web Full Form Variant
    return (
      <div ref={containerRef as any} className="relative w-full z-40">
        <div className="h-[52px] min-h-[52px] max-h-[52px] bg-stone-50 rounded-2xl px-4 border border-stone-200/80 hover:border-slate-400 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 focus-within:bg-white flex items-center transition-all duration-200 cursor-text shadow-2xs focus-within:shadow-sm">
          <div className="w-5 shrink-0 flex items-center justify-center">
            <Ionicons name="receipt-outline" size={18} color="#94A3B8" />
          </div>
          <input
            ref={inputRef as any}
            data-testid="smart-item-input"
            type="text"
            value={value || ''}
            placeholder={placeholder}
            autoFocus={autoFocus}
            onChange={(e) => {
              onChangeText(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(-1);
            }}
            onFocus={() => setIsOpen(true)}
            onBlur={() => {
              setTimeout(() => {
                if (onBlur) onBlur();
                setIsOpen(false);
              }, 200);
            }}
            onKeyDown={handleCustomKeyDown}
            className={`flex-1 h-full text-[16px] md:text-sm font-semibold text-slate-900 placeholder:text-slate-400 ml-3 bg-transparent border-none outline-none py-0 ${inputClassName}`}
          />
          {value.length > 0 && (
            <button
              type="button"
              data-testid="smart-item-clear"
              onClick={() => {
                onChangeText('');
                setIsOpen(true);
                inputRef.current?.focus();
              }}
              className="w-6 h-6 shrink-0 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-stone-200/60 transition-colors ml-1"
            >
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </button>
          )}
        </div>

        {/* Floating Smart Suggestion Dropdown */}
        {isOpen && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-stone-200/90 shadow-2xl overflow-hidden py-1.5 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-4 py-2 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
              <div className="flex items-center gap-1.5">
                <Ionicons name="sparkles" size={13} color="#059669" />
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Smart Suggestions
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-medium">
                From previous records • Tab / Enter to select
              </span>
            </div>

            <div className="max-h-64 overflow-y-auto py-1">
              {suggestions.map((s, idx) => {
                const cat = s.category_id ? categoryMap.get(s.category_id) : null;
                const meta = cat ? CATEGORY_META[cat.name] || CATEGORY_META['Other'] : null;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={`${s.item}-${idx}`}
                    type="button"
                    data-testid={`smart-suggestion-${idx}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(s);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isHighlighted ? 'bg-slate-900 text-white' : 'hover:bg-stone-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <View
                        className={`w-7 h-7 rounded-xl items-center justify-center ${
                          isHighlighted ? 'bg-white/15' : 'bg-stone-100'
                        }`}
                      >
                        <Ionicons
                          name="storefront-outline"
                          size={14}
                          color={isHighlighted ? '#FFFFFF' : '#475569'}
                        />
                      </View>
                      <div className="flex flex-col min-w-0">
                        <span
                          data-testid="smart-suggestion-name"
                          className={`text-sm font-bold truncate ${isHighlighted ? 'text-white' : 'text-slate-900'}`}
                        >
                          {s.item}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {cat && meta && (
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-2xs ${
                            isHighlighted ? 'bg-white/20 text-white' : ''
                          }`}
                          style={
                            !isHighlighted
                              ? { backgroundColor: meta.bg, color: meta.color }
                              : undefined
                          }
                        >
                          <Ionicons
                            name={(meta.icon || 'grid-outline') as any}
                            size={12}
                            color={isHighlighted ? '#FFFFFF' : meta.color}
                          />
                          <span>{cat.name}</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ================= NATIVE (iOS / Android) RENDER =================
  if (variant === 'table') {
    return (
      <View ref={containerRef} className="relative w-full z-40">
        <TextInput
          ref={inputRef}
          testID="smart-item-input"
          value={value || ''}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          autoFocus={autoFocus}
          onChangeText={(text) => {
            onChangeText(text);
            setIsOpen(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => {
            setIsOpen(true);
          }}
          onBlur={() => {
            setTimeout(() => {
              if (onBlur) onBlur();
              setIsOpen(false);
            }, 200);
          }}
          className={`w-full px-2.5 py-1 text-xs font-semibold text-slate-800 bg-transparent rounded-lg border border-transparent hover:border-stone-300 focus:border-slate-800 focus:bg-white transition-all ${inputClassName}`}
        />

        {/* Floating Dropdown for Table */}
        {isOpen && suggestions.length > 0 && (
          <View className="absolute left-0 top-full mt-1.5 z-50 min-w-[280px] max-w-[340px] bg-white rounded-2xl border border-stone-200/90 shadow-2xl overflow-hidden py-1">
            <View className="px-3 py-1.5 border-b border-stone-100 flex-row items-center justify-between">
              <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Previous Records
              </Text>
              <Text className="text-[10px] text-slate-400 font-medium">
                {suggestions.length} suggestions
              </Text>
            </View>

            <View className="max-h-56 py-1">
              {suggestions.map((s, idx) => {
                const cat = s.category_id ? categoryMap.get(s.category_id) : null;
                const meta = cat ? CATEGORY_META[cat.name] || CATEGORY_META['Other'] : null;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <AppPressable
                    key={`${s.item}-${idx}`}
                    testID={`smart-suggestion-${idx}`}
                    onPress={() => handleSelect(s)}
                    className={`w-full px-3 py-2 flex-row items-center justify-between transition-colors ${
                      isHighlighted ? 'bg-slate-900' : 'hover:bg-stone-50'
                    }`}
                  >
                    <View className="flex-row items-center gap-2 min-w-0 flex-1">
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color={isHighlighted ? '#94A3B8' : '#94A3B8'}
                      />
                      <Text
                        testID="smart-suggestion-name"
                        className={`text-xs font-bold truncate ${isHighlighted ? 'text-white' : 'text-slate-800'}`}
                      >
                        {s.item}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5 shrink-0">
                      {cat && meta && (
                        <View
                          className={`px-2 py-0.5 rounded-full flex-row items-center gap-1 ${
                            isHighlighted ? 'bg-white/20' : ''
                          }`}
                          style={
                            !isHighlighted
                              ? { backgroundColor: meta.bg }
                              : undefined
                          }
                        >
                          <Ionicons
                            name={(meta.icon || 'grid-outline') as any}
                            size={10}
                            color={isHighlighted ? '#FFFFFF' : meta.color}
                          />
                          <Text
                            style={{ color: isHighlighted ? '#FFFFFF' : meta.color }}
                            className="text-[10px] font-bold"
                          >
                            {cat.name}
                          </Text>
                        </View>
                      )}
                    </View>
                  </AppPressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  }

  // Native Full Form Variant (For Add Expense)
  return (
    <View ref={containerRef} className="relative w-full z-40">
      <View className="h-[52px] min-h-[52px] max-h-[52px] bg-stone-50 rounded-2xl px-4 border border-stone-200/80 hover:border-slate-400 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 focus-within:bg-white flex-row items-center transition-all duration-200 cursor-text shadow-2xs focus-within:shadow-sm">
        <View className="w-5 shrink-0 items-center justify-center">
          <Ionicons name="receipt-outline" size={18} color="#94A3B8" />
        </View>
        <TextInput
          ref={inputRef}
          testID="smart-item-input"
          value={value || ''}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          autoFocus={autoFocus}
          onChangeText={(text) => {
            onChangeText(text);
            setIsOpen(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => {
            setIsOpen(true);
          }}
          onBlur={() => {
            setTimeout(() => {
              if (onBlur) onBlur();
              setIsOpen(false);
            }, 200);
          }}
          className={`flex-1 h-full text-[16px] md:text-sm font-semibold text-slate-900 ml-3 bg-transparent py-0 ${inputClassName}`}
        />
        {value.length > 0 && (
          <AppPressable
            testID="smart-item-clear"
            onPress={() => {
              onChangeText('');
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            className="w-6 h-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-stone-200/60 transition-colors ml-1"
          >
            <Ionicons name="close-circle" size={16} color="#94A3B8" />
          </AppPressable>
        )}
      </View>

      {/* Floating Smart Suggestion Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <View className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-stone-200/90 shadow-2xl overflow-hidden py-1.5">
          <View className="px-4 py-2 border-b border-stone-100 flex-row items-center justify-between bg-stone-50/50">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="sparkles" size={13} color="#059669" />
              <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Smart Suggestions
              </Text>
            </View>
            <Text className="text-[10px] text-slate-400 font-medium">
              From previous records
            </Text>
          </View>

          <View className="max-h-64 py-1">
            {suggestions.map((s, idx) => {
              const cat = s.category_id ? categoryMap.get(s.category_id) : null;
              const meta = cat ? CATEGORY_META[cat.name] || CATEGORY_META['Other'] : null;
              const isHighlighted = idx === highlightedIndex;

              return (
                <AppPressable
                  key={`${s.item}-${idx}`}
                  testID={`smart-suggestion-${idx}`}
                  onPress={() => handleSelect(s)}
                  className={`w-full px-4 py-2.5 flex-row items-center justify-between gap-3 transition-all ${
                    isHighlighted ? 'bg-slate-900' : 'hover:bg-stone-50'
                  }`}
                >
                  <View className="flex-row items-center gap-2.5 min-w-0 flex-1">
                    <View
                      className={`w-7 h-7 rounded-xl items-center justify-center ${
                        isHighlighted ? 'bg-white/15' : 'bg-stone-100'
                      }`}
                    >
                      <Ionicons
                        name="storefront-outline"
                        size={14}
                        color={isHighlighted ? '#FFFFFF' : '#475569'}
                      />
                    </View>
                    <View className="flex-col min-w-0 flex-1">
                      <Text
                        testID="smart-suggestion-name"
                        className={`text-sm font-bold truncate ${isHighlighted ? 'text-white' : 'text-slate-900'}`}
                      >
                        {s.item}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center gap-2 shrink-0">
                    {cat && meta && (
                      <View
                        className={`px-2.5 py-1 rounded-full flex-row items-center gap-1 ${
                          isHighlighted ? 'bg-white/20' : ''
                        }`}
                        style={
                          !isHighlighted
                            ? { backgroundColor: meta.bg }
                            : undefined
                        }
                      >
                        <Ionicons
                          name={(meta.icon || 'grid-outline') as any}
                          size={12}
                          color={isHighlighted ? '#FFFFFF' : meta.color}
                        />
                        <Text
                          style={{ color: isHighlighted ? '#FFFFFF' : meta.color }}
                          className="text-xs font-bold"
                        >
                          {cat.name}
                        </Text>
                      </View>
                    )}
                  </View>
                </AppPressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}
