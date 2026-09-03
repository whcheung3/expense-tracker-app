import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TabulateLogo } from './TabulateLogo';
import { AppPressable } from './AppPressable';
import { useAuthLockStore } from '@/lib/auth-lock-store';

export function MasterPasswordGate() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember30Days, setRemember30Days] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    error,
    cooldownRemaining,
    unlockWithPassword,
    tickCooldown,
  } = useAuthLockStore();

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldownRemaining > 0) {
      const timer = setInterval(() => {
        tickCooldown();
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [cooldownRemaining > 0, tickCooldown]);

  const handleUnlock = async () => {
    if (!password.trim() || isSubmitting || cooldownRemaining > 0) return;

    setIsSubmitting(true);
    try {
      await unlockWithPassword(password, remember30Days);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLockedOut = cooldownRemaining > 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-[#FAF8F5] items-center justify-center p-4 sm:p-6"
    >
      <View className="w-full max-w-sm bg-white/95 rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-2xl items-center">
        {/* Brand Header */}
        <View className="items-center mb-3">
          <View className="p-1.5 rounded-2xl bg-stone-100/80 border border-stone-200/50 mb-3">
            <TabulateLogo size={56} />
          </View>
          <Text className="text-xl font-black text-slate-900 tracking-tight">
            TABULATE
          </Text>
          <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
            Household Expenses
          </Text>
        </View>

        {/* Security Badge */}
        <View className="flex-row items-center gap-1.5 bg-stone-100/90 border border-stone-200/60 px-3 py-1 rounded-full mb-6">
          <Ionicons name="shield-checkmark" size={13} color="#059669" />
          <Text className="text-xs font-semibold text-slate-600">
            Household Master Passcode
          </Text>
        </View>

        {/* Password Input Field */}
        <View className="w-full mb-4">
          <Text className="text-xs font-bold text-slate-700 mb-1.5 ml-1">
            Master Password
          </Text>
          <View className="w-full flex-row items-center bg-stone-50 border border-stone-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-emerald-600 focus-within:bg-white transition-all">
            <Ionicons name="key-outline" size={18} color="#94A3B8" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Enter password..."
              placeholderTextColor="#94A3B8"
              autoFocus
              editable={!isLockedOut}
              onSubmitEditing={handleUnlock}
              returnKeyType="go"
              autoCapitalize="none"
              autoCorrect={false}
              className="flex-1 ml-2.5 text-sm text-slate-900 font-medium"
              style={{ outlineStyle: 'none' } as any}
            />
            <AppPressable
              onPress={() => setShowPassword(!showPassword)}
              accessibilityLabel="Toggle password visibility"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="p-1 rounded-full hover:bg-stone-200/50 transition-colors"
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color="#64748B"
              />
            </AppPressable>
          </View>
        </View>

        {/* Error / Cooldown Message */}
        {error ? (
          <View className="w-full flex-row items-center gap-2 bg-rose-50 border border-rose-200/70 px-3.5 py-2 rounded-xl mb-4">
            <Ionicons name="alert-circle" size={16} color="#E11D48" />
            <Text className="text-xs font-semibold text-rose-700 flex-1">
              {error}
            </Text>
          </View>
        ) : null}

        {/* Remember this Device (30 Days) */}
        <AppPressable
          onPress={() => setRemember30Days(!remember30Days)}
          className="w-full flex-row items-start gap-2.5 mb-6 px-1"
        >
          <View
            className={`w-5 h-5 rounded-md items-center justify-center mt-0.5 border ${remember30Days
              ? 'bg-emerald-600 border-emerald-600'
              : 'bg-white border-stone-300'
              }`}
          >
            {remember30Days && (
              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
            )}
          </View>
          <View className="flex-1">
            <Text className="text-xs font-bold text-slate-800">
              Remember this device for 30 days
            </Text>
            <Text className="text-[11px] text-slate-400 mt-0.5">
              Launch instantly on this iPhone without re-entering
            </Text>
          </View>
        </AppPressable>

        {/* Unlock Button */}
        <AppPressable
          onPress={handleUnlock}
          disabled={!password.trim() || isSubmitting || isLockedOut}
          className={`w-full py-3.5 rounded-2xl flex-row items-center justify-center gap-2 shadow-xs transition-all ${!password.trim() || isSubmitting || isLockedOut
            ? 'bg-stone-300 opacity-60'
            : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800'
            }`}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons
                name={isLockedOut ? 'lock-closed' : 'lock-open-outline'}
                size={18}
                color="#FFFFFF"
              />
              <Text className="text-sm font-bold text-white tracking-wide">
                {isLockedOut
                  ? `Locked (${cooldownRemaining}s)`
                  : 'Unlock Vault'}
              </Text>
            </>
          )}
        </AppPressable>

        {/* Footer Note */}
        <View className="flex-row items-center gap-1 mt-6">
          <Ionicons name="lock-closed-outline" size={12} color="#94A3B8" />
          <Text className="text-[11px] text-slate-400 font-medium text-center">
            Zero data is loaded until unlocked
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
