/**
 * Global test setup — runs before every test file.
 *
 * Three jobs:
 *   1. Swap the real Supabase client for the in-memory fake (test/fake-supabase).
 *   2. Stub the handful of native modules that have no meaningful jsdom
 *      behaviour (icons, safe-area insets, AsyncStorage, the router).
 *   3. Reset every piece of shared mutable state between tests — the fake DB,
 *      the zustand stores, the api layer's module-level caches — so test order
 *      can never change an outcome.
 *
 * Every mock factory below only calls `require()`. That is deliberate: this
 * project's babel pipeline runs nativewind, which rewrites `React.createElement`
 * into a helper it injects at module scope, and Jest rejects a mock factory that
 * closes over anything out-of-scope. Keeping the factories to a bare require and
 * putting the implementation in test/mocks/ sidesteps that entirely.
 */
import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';

// Supabase reads these at import time. The values are irrelevant (the client is
// faked) but must exist, or createClient's URL validation throws on import.
process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'fake-anon-key-for-tests';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

// Faking `createClient` rather than `src/lib/supabase` means every importer —
// api.ts, app-store.ts, and anything added later — gets the fake for free,
// without each test file having to remember to mock a relative path.
jest.mock('@supabase/supabase-js', () => require('./mocks/supabase-js'));

jest.mock('expo-router', () => require('./mocks/expo-router'));

jest.mock('@expo/vector-icons', () => require('./mocks/expo-vector-icons'));

jest.mock('react-native-safe-area-context', () => require('./mocks/safe-area-context'));

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@vercel/analytics/react', () => ({
  Analytics: () => null,
}));

// ---------------------------------------------------------------------------
// jsdom gaps the app relies on
// ---------------------------------------------------------------------------

// Pinned so anything reading window.innerWidth directly is deterministic.
// Note this is NOT what useWindowDimensions reports: react-native-web reads
// document.documentElement.clientWidth, which jsdom fixes at 0, so every layout
// branch (isDesktop = width >= 1024, the sidebar's >= 768) renders on its
// mobile side by default. A test that needs a real width calls
// setViewportWidth(), which mirrors both onto the document element.
Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 900 });

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }),
  });
}

// Screens call these on focus; jsdom implements neither.
window.scrollTo = jest.fn() as any;
Element.prototype.scrollTo = Element.prototype.scrollTo ?? (jest.fn() as any);
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (jest.fn() as any);

if (!(global as any).ResizeObserver) {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// ---------------------------------------------------------------------------
// Per-test reset
// ---------------------------------------------------------------------------

beforeEach(() => {
  const { fakeSupabase } = require('./fake-supabase');
  const { seedDb } = require('./fixtures');
  const { resetAppStore } = require('./store-utils');
  const { clearApiCaches } = require('./api-utils');

  const { resetRouterMock } = require('./mocks/expo-router');
  const { useAuthLockStore, AUTH_STORAGE_KEY, AUTH_LOCKOUT_KEY, AUTH_DURATION_MS } = require('@/lib/auth-lock-store');
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  process.env.EXPO_PUBLIC_APP_PASSWORD = process.env.EXPO_PUBLIC_APP_PASSWORD || 'test-secret-password-123';

  fakeSupabase.reset(seedDb());
  clearApiCaches();
  resetAppStore();
  resetRouterMock();
  AsyncStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({ authenticated: true, expiresAt: Date.now() + AUTH_DURATION_MS })
  );
  AsyncStorage.removeItem(AUTH_LOCKOUT_KEY);
  useAuthLockStore.setState({
    isUnlocked: true,
    isLoading: false,
    error: null,
    failedAttempts: 0,
    cooldownUntil: null,
    cooldownRemaining: 0,
  });
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

// react-native-web logs deprecation notices for props this codebase uses
// widely. Keeping them would bury real warnings under noise, so only those
// exact messages are dropped — everything else still prints.
const originalWarn = console.warn;
const SILENCED_WARNINGS = [
  'props.pointerEvents is deprecated',
  '"shadow*" style props are deprecated',
  '"textShadow*" style props are deprecated',
  'style.resizeMode is deprecated',
  'accessibilityLabel is deprecated',
  // react-native-web's responder system keeps one touch-history bank per module
  // registry. A mouse press on a TextInput is not recorded there, so the mouse
  // *up* that follows it looks like a release with nothing to release — which
  // it warns about, or not, depending purely on which test rendered a
  // responder-capable node first. Nothing in the app or the test is wrong; the
  // message is pure test-order noise and would otherwise make the suite look
  // non-deterministic.
  'Cannot record touch end without a touch start',
];
console.warn = (...args: any[]) => {
  const first = typeof args[0] === 'string' ? args[0] : '';
  if (SILENCED_WARNINGS.some((needle) => first.includes(needle))) return;
  originalWarn(...args);
};
