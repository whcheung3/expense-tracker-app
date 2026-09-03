/**
 * The shells every screen renders inside: the entry route, the root layout that
 * loads the household and owns the app chrome, and the tab bar's screen list.
 */
import React from 'react';
import {
  act,
  freezeTime,
  iconNameOf,
  render,
  renderScreen,
  screen,
  setViewportWidth,
} from '@harness/test-utils';
import Index from '@app/index';
import RootLayout from '@app/_layout';
import TabLayout from '@app/(tabs)/_layout';
import { Tabs, redirectSpy } from '@harness/mocks/expo-router';
import { fakeSupabase } from '@harness/fake-supabase';
import { appState } from '@harness/store-utils';
import { toast } from '@/lib/toast-store';
import { useAuthLockStore } from '@/lib/auth-lock-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { seedDb } from '@harness/fixtures';

const DESKTOP_WIDTH = 1280;
/** One pixel under the sidebar's `width >= 768` breakpoint. */
const PHONE_WIDTH = 767;

/** Alias kept for readability: every call here is about crossing a breakpoint. */
const setWindowWidth = setViewportWidth;

describe('Index', () => {
  it('sends the entry route straight to the tab navigator', () => {
    const { container } = render(<Index />);

    expect(redirectSpy).toHaveBeenCalledWith('/(tabs)');
    // The redirect renders nothing of its own — there is no flash of an empty screen.
    expect(container).toBeEmptyDOMElement();
  });
});

describe('RootLayout', () => {
  it('loads the household on mount so every tab has data to render', async () => {
    setWindowWidth(DESKTOP_WIDTH);

    await renderScreen(<RootLayout />);

    expect(appState().users.map((u) => u.name)).toEqual(['Rachel', 'Sam']);
    expect(appState().accounts).toHaveLength(10);
    expect(appState().categories).toHaveLength(19);
    expect(appState().isLoading).toBe(false);
    // The data came from the database, not from a store some other test seeded.
    expect(fakeSupabase.countQueries('users', 'select')).toBeGreaterThan(0);
  });

  it('names the browser tab', async () => {
    // Cleared first, otherwise an earlier render in this file would satisfy the
    // assertion without this mount doing anything.
    document.title = '';
    setWindowWidth(DESKTOP_WIDTH);

    await renderScreen(<RootLayout />);

    expect(document.title).toBe('Tabulate | Household Expenses');
  });

  it('shows the sidebar on a desktop-width window', async () => {
    setWindowWidth(DESKTOP_WIDTH);

    await renderScreen(<RootLayout />);

    expect(screen.getByText('TABULATE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wallet' })).toBeInTheDocument();
  });

  it('drops the sidebar below the desktop breakpoint, where the tab bar takes over', async () => {
    setWindowWidth(PHONE_WIDTH);

    await renderScreen(<RootLayout />);

    expect(screen.queryByText('TABULATE')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wallet' })).not.toBeInTheDocument();
  });

  it('mounts the toast container so any screen can raise a toast', async () => {
    // The toast dismisses itself on a 3.5s timer; freezing the clock keeps that
    // timer under the test's control instead of firing after the test ends.
    freezeTime();
    setWindowWidth(DESKTOP_WIDTH);
    await renderScreen(<RootLayout />);

    expect(screen.queryByText('Card added to wallet')).not.toBeInTheDocument();

    act(() => {
      toast.success('Card added to wallet');
    });

    expect(screen.getByText('Card added to wallet')).toBeInTheDocument();
  });

  it('locks the application behind MasterPasswordGate and prevents database fetch when locked', async () => {
    await AsyncStorage.clear();
    useAuthLockStore.setState({ isUnlocked: false, isLoading: false });
    fakeSupabase.reset(seedDb());

    await renderScreen(<RootLayout />);

    expect(screen.getByText('Household Master Passcode')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter password...')).toBeInTheDocument();
    expect(fakeSupabase.countQueries('users', 'select')).toBe(0);
  });
});

describe('TabLayout', () => {
  const RealTabsScreen = Tabs.Screen;

  /**
   * The router mock renders <Tabs.Screen> as null, because nothing else in the
   * suite needs a live navigator. Standing in a probe that prints each screen's
   * label and its icon is what makes the declared tab list assertable at all.
   */
  beforeEach(() => {
    (Tabs as any).Screen = function TabScreenProbe({ name, options }: any) {
      const label =
        typeof options?.tabBarLabel === 'function' ? options.tabBarLabel() : options?.title;
      return (
        <div data-testid={`tab-screen-${name}`}>
          <div>{label}</div>
          <div data-testid={`tab-icon-${name}`}>
            {options?.tabBarIcon?.({ color: '#94A3B8', focused: false })}
          </div>
          <div data-testid={`tab-icon-active-${name}`}>
            {options?.tabBarIcon?.({ color: '#0F172A', focused: true })}
          </div>
        </div>
      );
    };
  });

  afterEach(() => {
    (Tabs as any).Screen = RealTabsScreen;
  });

  function tabNames(): string[] {
    return Array.from(document.querySelectorAll('[data-testid^="tab-screen-"]')).map((el) =>
      el.getAttribute('data-testid')!.replace('tab-screen-', '')
    );
  }

  function iconOf(testId: string): string | null {
    return iconNameOf(screen.getByTestId(testId).querySelector('[data-icon-name]'));
  }

  it('lists every tab, left to right, with add in the middle', () => {
    render(<TabLayout />);

    expect(tabNames()).toEqual(['index', 'transactions', 'add', 'tabular', 'wallet']);
  });

  it('labels every tab except the add button, which is icon-only', () => {
    render(<TabLayout />);

    for (const label of ['Home', 'Transactions', 'Tabular', 'Wallet']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText('Add Expense')).not.toBeInTheDocument();
    expect(iconOf('tab-icon-add')).toBe('add');
  });

  it('fills in the icon of the tab you are on', () => {
    render(<TabLayout />);

    expect(iconOf('tab-icon-index')).toBe('home-outline');
    expect(iconOf('tab-icon-active-index')).toBe('home');
    expect(iconOf('tab-icon-transactions')).toBe('receipt-outline');
    expect(iconOf('tab-icon-active-transactions')).toBe('receipt');
    expect(iconOf('tab-icon-tabular')).toBe('reader-outline');
    expect(iconOf('tab-icon-active-tabular')).toBe('reader');
    expect(iconOf('tab-icon-wallet')).toBe('card-outline');
    expect(iconOf('tab-icon-active-wallet')).toBe('card');
  });
});
