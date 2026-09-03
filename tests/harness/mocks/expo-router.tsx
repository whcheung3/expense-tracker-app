/**
 * expo-router stand-in.
 *
 * Booting the real router would mean mounting the whole app/ tree just to
 * assert on one screen. Instead every navigation entry point is a jest.fn a
 * test can assert on, and `useFocusEffect` fires on mount — which is what
 * actually happens when a tab is opened, and is the trigger for most of the
 * screens' data fetching.
 *
 * Route params live in a module-level variable rather than in a
 * `mockReturnValue`, so `resetRouterMock()` (called from the suite-wide
 * beforeEach) can genuinely clear them. `clearMocks` only wipes call history,
 * not a return value a previous test installed.
 */
import React from 'react';

export const router = {
  push: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  setParams: jest.fn(),
  dismiss: jest.fn(),
  dismissAll: jest.fn(),
  reload: jest.fn(),
};

export const useRouter = jest.fn(() => router);

let searchParams: Record<string, any> = {};

export const useLocalSearchParams = jest.fn(() => searchParams);
export const useGlobalSearchParams = jest.fn(() => searchParams);
export const useSearchParams = jest.fn(() => searchParams);

let pathname = '/';
export const usePathname = jest.fn(() => pathname);
export const useSegments = jest.fn(() => [] as string[]);

export const navigationMock = {
  setParams: jest.fn(),
  navigate: jest.fn(),
  goBack: jest.fn(),
  setOptions: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
  removeListener: jest.fn(),
  isFocused: jest.fn(() => true),
};

export const useNavigation = jest.fn(() => navigationMock);

/**
 * The real hook runs its callback when the screen gains focus and runs the
 * returned cleanup when it loses focus or unmounts — which is exactly
 * useEffect's contract for a screen that is mounted and focused.
 */
export const useFocusEffect = (callback: () => void | (() => void)) => {
  React.useEffect(callback, [callback]);
};

export const useIsFocused = jest.fn(() => true);

/** Records where a <Redirect> pointed, instead of navigating anywhere. */
export const redirectSpy = jest.fn();

export function Redirect({ href }: { href: string }) {
  redirectSpy(href);
  return null;
}

export function Slot() {
  return null;
}

export function Link({ href, children, ...rest }: any) {
  return React.createElement('a', { href: String(href), ...rest }, children);
}

export function Stack({ children }: any) {
  return React.createElement(React.Fragment, null, children);
}
Stack.Screen = function StackScreen() {
  return null;
};

export function Tabs({ children }: any) {
  return React.createElement(React.Fragment, null, children);
}
Tabs.Screen = function TabsScreen() {
  return null;
};

export const SplashScreen = {
  preventAutoHideAsync: jest.fn(async () => {}),
  hideAsync: jest.fn(async () => {}),
};

export const ErrorBoundary = ({ children }: any) =>
  React.createElement(React.Fragment, null, children);

// ---------------------------------------------------------------------------
// Test controls
// ---------------------------------------------------------------------------

/** Sets the params `useLocalSearchParams()` will return, e.g. `{ editId: 'txn-1' }`. */
export function mockSearchParams(params: Record<string, any>): void {
  searchParams = params;
}

export function mockPathname(next: string): void {
  pathname = next;
}

/** Called from the suite-wide beforeEach — clears params, path and call history. */
export function resetRouterMock(): void {
  searchParams = {};
  pathname = '/';
  for (const fn of [
    router.push,
    router.replace,
    router.navigate,
    router.back,
    router.setParams,
    router.dismiss,
    router.dismissAll,
    router.reload,
    redirectSpy,
    navigationMock.setParams,
    navigationMock.navigate,
    navigationMock.goBack,
    navigationMock.setOptions,
  ]) {
    fn.mockClear();
  }
}
