import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useAuthLockStore,
  AUTH_STORAGE_KEY,
  AUTH_LOCKOUT_KEY,
  AUTH_DURATION_MS,
  COOLDOWN_DURATION_SEC,
  getMasterPassword,
} from '@/lib/auth-lock-store';

describe('AuthLockStore', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useAuthLockStore.setState({
      isUnlocked: false,
      isLoading: true,
      error: null,
      failedAttempts: 0,
      cooldownUntil: null,
      cooldownRemaining: 0,
    });
  });

  it('reports locked when storage has no token', async () => {
    const isAuth = await useAuthLockStore.getState().checkAuthStatus();
    expect(isAuth).toBe(false);
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);
    expect(useAuthLockStore.getState().isLoading).toBe(false);
  });

  it('unlocks automatically when a valid unexpired 30-day token exists in storage', async () => {
    const validToken = {
      authenticated: true,
      expiresAt: Date.now() + AUTH_DURATION_MS,
      savedAt: Date.now(),
    };
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(validToken));

    const isAuth = await useAuthLockStore.getState().checkAuthStatus();
    expect(isAuth).toBe(true);
    expect(useAuthLockStore.getState().isUnlocked).toBe(true);
  });

  it('rejects and purges an expired token', async () => {
    const expiredToken = {
      authenticated: true,
      expiresAt: Date.now() - 1000,
      savedAt: Date.now() - AUTH_DURATION_MS - 1000,
    };
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(expiredToken));

    const isAuth = await useAuthLockStore.getState().checkAuthStatus();
    expect(isAuth).toBe(false);
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);

    const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    expect(stored).toBeNull();
  });

  it('rejects incorrect password and tracks attempt count', async () => {
    const success = await useAuthLockStore.getState().unlockWithPassword('wrong_password');
    expect(success).toBe(false);
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);
    expect(useAuthLockStore.getState().failedAttempts).toBe(1);
    expect(useAuthLockStore.getState().error).toContain('1/5');

    // Stored in AsyncStorage as well
    const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
    expect(storedLockout).not.toBeNull();
    expect(JSON.parse(storedLockout!).failedAttempts).toBe(1);
  });

  it('triggers cooldown after 5 failed attempts and writes to storage', async () => {
    for (let i = 0; i < 4; i++) {
      await useAuthLockStore.getState().unlockWithPassword('bad_pass');
    }
    expect(useAuthLockStore.getState().cooldownUntil).toBeNull();

    // 5th attempt
    await useAuthLockStore.getState().unlockWithPassword('bad_pass');
    expect(useAuthLockStore.getState().cooldownUntil).toBeGreaterThan(Date.now());
    expect(useAuthLockStore.getState().error).toContain('Locked for');

    const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
    expect(storedLockout).not.toBeNull();
    const parsed = JSON.parse(storedLockout!);
    expect(parsed.failedAttempts).toBe(5);
    expect(parsed.cooldownUntil).toBeGreaterThan(Date.now());
  });

  it('persists 30s lockout across page reload (resetting Zustand in-memory state)', async () => {
    // 1. Fail 5 times to trigger 30s lock
    for (let i = 0; i < 5; i++) {
      await useAuthLockStore.getState().unlockWithPassword('wrong_guess');
    }
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(COOLDOWN_DURATION_SEC);

    // 2. Simulate page reload by resetting Zustand in-memory store to initial state
    useAuthLockStore.setState({
      isUnlocked: false,
      isLoading: true,
      error: null,
      failedAttempts: 0,
      cooldownUntil: null,
      cooldownRemaining: 0,
    });

    // 3. Page initialization calls checkAuthStatus() on load
    const isAuth = await useAuthLockStore.getState().checkAuthStatus();
    expect(isAuth).toBe(false);

    // 4. Verify lockout is STILL active from storage!
    const state = useAuthLockStore.getState();
    expect(state.cooldownUntil).not.toBeNull();
    expect(state.cooldownRemaining).toBeGreaterThan(0);
    expect(state.cooldownRemaining).toBeLessThanOrEqual(COOLDOWN_DURATION_SEC);
    expect(state.failedAttempts).toBe(5);
    expect(state.error).toContain('Too many failed attempts');

    // 5. Attempting to unlock during persistent cooldown is blocked
    const tryUnlock = await useAuthLockStore.getState().unlockWithPassword('any_secret');
    expect(tryUnlock).toBe(false);
  });

  it('persists failed attempt counter across page reload', async () => {
    // Fail 3 times
    for (let i = 0; i < 3; i++) {
      await useAuthLockStore.getState().unlockWithPassword('wrong');
    }

    // Simulate page reload
    useAuthLockStore.setState({
      isUnlocked: false,
      isLoading: true,
      error: null,
      failedAttempts: 0,
      cooldownUntil: null,
      cooldownRemaining: 0,
    });

    // Page initialization
    await useAuthLockStore.getState().checkAuthStatus();

    // 3 failed attempts should be restored
    expect(useAuthLockStore.getState().failedAttempts).toBe(3);
    expect(useAuthLockStore.getState().error).toContain('3/5 attempts');

    // 4th and 5th attempts should trigger lockout
    await useAuthLockStore.getState().unlockWithPassword('wrong');
    expect(useAuthLockStore.getState().failedAttempts).toBe(4);

    await useAuthLockStore.getState().unlockWithPassword('wrong');
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(COOLDOWN_DURATION_SEC);
  });

  it('clears expired cooldown when checkAuthStatus is called after cooldown duration has passed', async () => {
    // Simulate an expired lockout in storage
    const expiredLockout = {
      failedAttempts: 5,
      cooldownUntil: Date.now() - 5000,
      lastAttemptAt: Date.now() - 35000,
    };
    await AsyncStorage.setItem(AUTH_LOCKOUT_KEY, JSON.stringify(expiredLockout));

    // Page load
    await useAuthLockStore.getState().checkAuthStatus();

    expect(useAuthLockStore.getState().cooldownUntil).toBeNull();
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(0);
    expect(useAuthLockStore.getState().failedAttempts).toBe(0);
    expect(useAuthLockStore.getState().error).toBeNull();

    const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
    expect(storedLockout).toBeNull();
  });

  it('ticks down cooldown timer and resets upon reaching zero', async () => {
    for (let i = 0; i < 5; i++) {
      await useAuthLockStore.getState().unlockWithPassword('wrong');
    }
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(COOLDOWN_DURATION_SEC);

    // Mock time forward
    const initialCooldown = useAuthLockStore.getState().cooldownUntil!;
    jest.spyOn(Date, 'now').mockReturnValue(initialCooldown - 10000); // 10s remaining
    useAuthLockStore.getState().tickCooldown();
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(10);

    // Timer expires
    jest.spyOn(Date, 'now').mockReturnValue(initialCooldown + 1000);
    useAuthLockStore.getState().tickCooldown();
    expect(useAuthLockStore.getState().cooldownRemaining).toBe(0);
    expect(useAuthLockStore.getState().cooldownUntil).toBeNull();
    expect(useAuthLockStore.getState().failedAttempts).toBe(0);

    jest.restoreAllMocks();
  });

  it('successfully unlocks with correct password and saves 30-day session', async () => {
    const master = getMasterPassword();
    const success = await useAuthLockStore.getState().unlockWithPassword(master, true);

    expect(success).toBe(true);
    expect(useAuthLockStore.getState().isUnlocked).toBe(true);
    expect(useAuthLockStore.getState().error).toBeNull();

    const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored!);
    expect(parsed.authenticated).toBe(true);
    expect(parsed.expiresAt).toBeGreaterThan(Date.now());

    // Lockout key should be removed
    const storedLockout = await AsyncStorage.getItem(AUTH_LOCKOUT_KEY);
    expect(storedLockout).toBeNull();
  });

  it('locks the app and clears stored token when lockApp is called', async () => {
    // First unlock
    const master = getMasterPassword();
    await useAuthLockStore.getState().unlockWithPassword(master, true);
    expect(useAuthLockStore.getState().isUnlocked).toBe(true);

    // Call lockApp
    await useAuthLockStore.getState().lockApp();
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);

    const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    expect(stored).toBeNull();
  });

  it('fails safely and warns if password is not configured in env vars', async () => {
    const oldEnv = process.env.EXPO_PUBLIC_APP_PASSWORD;
    delete process.env.EXPO_PUBLIC_APP_PASSWORD;
    delete process.env.EXPO_PUBLIC_HOUSEHOLD_PASSWORD;
    delete process.env.EXPO_PUBLIC_APP_PASSCODE;

    const success = await useAuthLockStore.getState().unlockWithPassword('anything');
    expect(success).toBe(false);
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);
    expect(useAuthLockStore.getState().error).toContain('not configured in environment variables');

    process.env.EXPO_PUBLIC_APP_PASSWORD = oldEnv;
  });
});
