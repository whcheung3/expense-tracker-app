/**
 * The single import for component and screen tests.
 *
 * Re-exports everything from @testing-library/react — the DOM one, because the
 * app renders through react-native-web and the output really is DOM — plus the
 * app-specific helpers below.
 */
import React from 'react';
import { act, render, type RenderOptions, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

export * from '@testing-library/react';
export { userEvent };

/**
 * True while jest's modern fake timers are installed.
 *
 * @sinonjs/fake-timers hangs a `.clock` off the globals it replaces, which is
 * the only reliable signal — `jest.isMockFunction` does not recognise them.
 */
function usingFakeTimers(): boolean {
  try {
    return typeof (globalThis.setTimeout as any)?.clock === 'object';
  } catch {
    return false;
  }
}

/**
 * user-event waits on real time by default, which deadlocks under fake timers.
 * Handing it an advance function that no-ops on real timers makes the same
 * setup work either way.
 */
function makeUser() {
  return userEvent.setup({
    advanceTimers: (ms: number) => {
      if (usingFakeTimers()) jest.advanceTimersByTime(ms);
    },
  });
}

/**
 * Renders with `user-event` already wired up, since nearly every interaction
 * test needs both. Returns the usual RTL result plus `user`.
 */
export function renderWithUser(
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'queries'>
): RenderResult & { user: ReturnType<typeof userEvent.setup> } {
  const user = makeUser();
  return { user, ...render(ui, options) };
}

/**
 * Renders a screen and lets its mount-time work settle.
 *
 * Every tab kicks off background fetches on mount and on focus — fetchMonthData,
 * refreshAccounts, the six-month history — and each resolves into a state
 * update. Without draining them first, React logs "not wrapped in act(...)" and
 * assertions race the data. Await this instead of bare `render`.
 */
export async function renderScreen(
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'queries'>
): Promise<RenderResult & { user: ReturnType<typeof userEvent.setup> }> {
  const user = makeUser();
  let result!: RenderResult;

  await act(async () => {
    result = render(ui, options);
  });
  await settle();

  return { user, ...result };
}

/**
 * Drains the microtask queue a few times inside act(), so promise chains that
 * re-enter React (fetch -> setState -> another fetch) fully unwind.
 */
export async function settle(rounds = 3): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

/**
 * Sets the viewport react-native-web reports through useWindowDimensions.
 *
 * Layout branches key off it — `isDesktop = width >= 1024` on the screens,
 * `width >= 768 && Platform.OS === 'web'` for the sidebar — so a test that
 * asserts on the desktop rail has to say so rather than inherit jsdom's default.
 *
 * Setting `window.innerWidth` alone is not enough: react-native-web reads the
 * dimension off `document.documentElement.clientWidth`, which jsdom hardcodes
 * to 0 no matter what `innerWidth` says. Mirroring the two onto the document
 * element is what makes the resize event below actually move a breakpoint.
 */
export function setViewportWidth(width: number, height = 900): void {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', {
    writable: true,
    configurable: true,
    value: height,
  });
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    get: () => window.innerWidth,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    get: () => window.innerHeight,
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

/**
 * Pins the clock. Several code paths read the current time — the dashboard
 * greeting, the Add screen's default date, "today" in the calendar — and would
 * otherwise change behaviour depending on when the suite runs.
 *
 * Timers are faked too, so anything on a setTimeout (the toast's 3.5s
 * auto-dismiss, the month bar's 50ms auto-scroll) is under the test's control.
 * `afterEach` restores real timers, so no cleanup is needed per test.
 */
export function freezeTime(when: Date | string = '2026-08-15T12:00:00-04:00'): void {
  jest.useFakeTimers({
    now: new Date(when),
    // Leaving queueMicrotask real keeps promise-based code flowing normally.
    doNotFake: ['queueMicrotask', 'performance'],
  });
}

/** Lets every already-resolved promise settle. Alias of `settle()` for readability. */
export async function flushPromises(): Promise<void> {
  await settle();
}

/**
 * Advances fake timers inside act(), so React processes whatever they
 * scheduled. Safe to call when real timers are in use — it just drains
 * microtasks instead.
 */
export async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    if (usingFakeTimers()) jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
}

/**
 * react-native-web renders `testID` as `data-testid`, so RTL's `getByTestId`
 * works directly. This is for the reverse direction — building the selector
 * string when reaching for `container.querySelector`.
 */
export function testIdSelector(testId: string): string {
  return `[data-testid="${testId}"]`;
}

/** The name of the icon rendered by a node produced by the icon mock. */
export function iconNameOf(element: Element | null): string | null {
  return element?.getAttribute('data-icon-name') ?? null;
}
