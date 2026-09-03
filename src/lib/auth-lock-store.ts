import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const AUTH_STORAGE_KEY = 'tabulate_master_auth_v1';
export const AUTH_LOCKOUT_KEY = 'tabulate_master_auth_lockout_v1';
export const AUTH_DURATION_DAYS = 30;
export const AUTH_DURATION_MS = AUTH_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const COOLDOWN_DURATION_SEC = 30;
export const ATTEMPTS_EXPIRY_MS = 15 * 60 * 1000;

export interface AuthLockState {
  isUnlocked: boolean;
  isLoading: boolean;
  error: string | null;
  failedAttempts: number;
  cooldownUntil: number | null;
  cooldownRemaining: number;

  checkAuthStatus: () => Promise<boolean>;
  unlockWithPassword: (password: string, remember30Days?: boolean) => Promise<boolean>;
  lockApp: () => Promise<void>;
  tickCooldown: () => void;
}

export function getMasterPassword(): string {
  return (process.env.EXPO_PUBLIC_APP_PASSWORD || '').trim();
}

export const useAuthLockStore = create<AuthLockState>((set, get) => ({
  isUnlocked: false,
  isLoading: true,
  error: null,
  failedAttempts: 0,
  cooldownUntil: null,
  cooldownRemaining: 0,

  checkAuthStatus: async () => {
    try {
      set({ isLoading: true });

      // 1. Check persistent lockout / rate limit status first
      try {
        const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
        if (storedLockout) {
          const parsed = JSON.parse(storedLockout);
          const now = Date.now();
          const { failedAttempts = 0, cooldownUntil = null, lastAttemptAt = 0 } = parsed;

          if (cooldownUntil && now < cooldownUntil) {
            const remaining = Math.ceil((cooldownUntil - now) / 1000);
            set({
              failedAttempts,
              cooldownUntil,
              cooldownRemaining: remaining,
              error: `Too many failed attempts. Please wait ${remaining}s.`,
            });
          } else if (cooldownUntil && now >= cooldownUntil) {
            // Cooldown expired while away
            await AsyncStorage.removeItem(AUTH_LOCKOUT_KEY);
            set({
              failedAttempts: 0,
              cooldownUntil: null,
              cooldownRemaining: 0,
              error: null,
            });
          } else if (lastAttemptAt && now - lastAttemptAt > ATTEMPTS_EXPIRY_MS) {
            // Expired attempt window
            await AsyncStorage.removeItem(AUTH_LOCKOUT_KEY);
            set({
              failedAttempts: 0,
              cooldownUntil: null,
              cooldownRemaining: 0,
              error: null,
            });
          } else if (failedAttempts > 0) {
            set({
              failedAttempts,
              cooldownUntil: null,
              cooldownRemaining: 0,
              error: `Incorrect password. (${failedAttempts}/${MAX_ATTEMPTS} attempts)`,
            });
          }
        }
      } catch (e) {
        console.error('Failed to read lockout status from storage:', e);
      }

      // 2. Check persistent 30-day session token
      const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.expiresAt && Date.now() < parsed.expiresAt) {
          set({ isUnlocked: true, isLoading: false, error: null });
          return true;
        }
        // Expired token
        await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      }

      set({ isUnlocked: false, isLoading: false });
      return false;
    } catch {
      set({ isUnlocked: false, isLoading: false });
      return false;
    }
  },

  unlockWithPassword: async (password: string, remember30Days: boolean = true) => {
    const now = Date.now();
    let { cooldownUntil, failedAttempts } = get();

    // Check rate limit / cooldown in memory
    if (cooldownUntil) {
      if (now < cooldownUntil) {
        const remaining = Math.ceil((cooldownUntil - now) / 1000);
        set({
          error: `Too many failed attempts. Please wait ${remaining}s.`,
          cooldownRemaining: remaining,
        });
        return false;
      } else {
        // Cooldown passed
        await AsyncStorage.removeItem(AUTH_LOCKOUT_KEY).catch(() => {});
        cooldownUntil = null;
        failedAttempts = 0;
        set({ cooldownUntil: null, cooldownRemaining: 0, failedAttempts: 0, error: null });
      }
    } else {
      // Defensive: check storage directly in case state was reset before checkAuthStatus finished
      try {
        const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
        if (storedLockout) {
          const parsed = JSON.parse(storedLockout);
          if (parsed?.cooldownUntil && now < parsed.cooldownUntil) {
            const remaining = Math.ceil((parsed.cooldownUntil - now) / 1000);
            set({
              failedAttempts: parsed.failedAttempts || MAX_ATTEMPTS,
              cooldownUntil: parsed.cooldownUntil,
              cooldownRemaining: remaining,
              error: `Too many failed attempts. Please wait ${remaining}s.`,
            });
            return false;
          }
        }
      } catch {}
    }

    const correctPassword = getMasterPassword();
    if (!correctPassword) {
      set({
        error: 'Master password is not configured in environment variables (EXPO_PUBLIC_APP_PASSWORD).',
      });
      return false;
    }

    const trimmedInput = (password || '').trim();

    if (trimmedInput === correctPassword) {
      // Success! Clear any lockout records
      try {
        await AsyncStorage.removeItem(AUTH_LOCKOUT_KEY);
      } catch (e) {
        console.error('Failed to clear lockout storage:', e);
      }

      if (remember30Days) {
        try {
          const authPayload = {
            authenticated: true,
            expiresAt: Date.now() + AUTH_DURATION_MS,
            savedAt: Date.now(),
          };
          await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authPayload));
        } catch (e) {
          console.error('Failed to persist auth session to storage:', e);
        }
      }

      set({
        isUnlocked: true,
        error: null,
        failedAttempts: 0,
        cooldownUntil: null,
        cooldownRemaining: 0,
      });
      return true;
    }

    // Failed password
    const newAttempts = (failedAttempts || 0) + 1;
    if (newAttempts >= MAX_ATTEMPTS) {
      const cooldownTime = Date.now() + COOLDOWN_DURATION_SEC * 1000;
      const lockoutPayload = {
        failedAttempts: newAttempts,
        cooldownUntil: cooldownTime,
        lastAttemptAt: Date.now(),
      };
      try {
        await AsyncStorage.setItem(AUTH_LOCKOUT_KEY, JSON.stringify(lockoutPayload));
      } catch (e) {
        console.error('Failed to persist lockout to storage:', e);
      }

      set({
        error: `Incorrect password. Locked for ${COOLDOWN_DURATION_SEC}s.`,
        failedAttempts: newAttempts,
        cooldownUntil: cooldownTime,
        cooldownRemaining: COOLDOWN_DURATION_SEC,
      });
    } else {
      const lockoutPayload = {
        failedAttempts: newAttempts,
        cooldownUntil: null,
        lastAttemptAt: Date.now(),
      };
      try {
        await AsyncStorage.setItem(AUTH_LOCKOUT_KEY, JSON.stringify(lockoutPayload));
      } catch (e) {
        console.error('Failed to persist attempt count to storage:', e);
      }

      set({
        error: `Incorrect password. (${newAttempts}/${MAX_ATTEMPTS} attempts)`,
        failedAttempts: newAttempts,
      });
    }
    return false;
  },

  lockApp: async () => {
    try {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      await AsyncStorage.removeItem(AUTH_LOCKOUT_KEY);
    } catch (e) {
      console.error('Failed to remove auth token or lockout:', e);
    }
    set({
      isUnlocked: false,
      error: null,
      failedAttempts: 0,
      cooldownUntil: null,
      cooldownRemaining: 0,
    });
  },

  tickCooldown: () => {
    const { cooldownUntil } = get();
    if (!cooldownUntil) return;

    const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
    if (remaining <= 0) {
      AsyncStorage.removeItem(AUTH_LOCKOUT_KEY).catch(() => {});
      set({ cooldownUntil: null, cooldownRemaining: 0, error: null, failedAttempts: 0 });
    } else {
      set({
        cooldownRemaining: remaining,
        error: `Too many failed attempts. Please wait ${remaining}s.`,
      });
    }
  },
}));
