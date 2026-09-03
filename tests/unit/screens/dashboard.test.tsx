/**
 * Dashboard screen — the tab that greets the household, settles the month and
 * summarises where the money went.
 *
 * Every test drives the screen the way the app does: an empty store, then
 * `renderScreen` lets the mount-time fetches run against the in-memory
 * Supabase. Scenarios are therefore set up by replacing rows in the fake
 * database rather than by seeding the store, because the screen re-fetches the
 * selected month on mount and would overwrite anything pre-loaded.
 */
import React from 'react';
import DashboardScreen, {
  computeCategoryPerformance,
  getTorontoGreeting,
} from '@app/(tabs)/index';
import {
  act,
  freezeTime,
  renderScreen,
  screen,
  settle,
  within,
} from '@harness/test-utils';
import { fakeSupabase } from '@harness/fake-supabase';
import {
  CATEGORIES,
  JUL_2026_TRANSACTIONS,
  JUN_2026_TRANSACTIONS,
  USER_RACHEL,
  USER_SAM,
  categoryId,
  makeTransaction,
} from '@harness/fixtures';

const AUGUST = new Date(2026, 7, 1, 12, 0, 0);

/**
 * The analytics card's headline figure, scoped to that card's own header —
 * the six-month comparison chart prints the very same number further down the
 * page, so an unscoped query would be ambiguous.
 */
function analyticsHeader(): HTMLElement {
  return screen.getByText('Monthly Expenses Analytics').parentElement as HTMLElement;
}

function balanceRow(testId: string): HTMLElement {
  return screen.getByTestId(testId);
}

/** The category breakdown in render order, as readable category names. */
function renderedCategoryOrder(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[data-testid^="category-card-"]')).map((node) => {
    const id = node.getAttribute('data-testid')!.replace('category-card-', '');
    return CATEGORIES.find((c) => c.id === id)!.name;
  });
}

describe('Dashboard greeting', () => {
  it('says good morning when it is 08:00 in Toronto', async () => {
    freezeTime('2026-08-15T08:00:00-04:00');
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('Good morning, Sam')).toBeInTheDocument();
  });

  it('says good afternoon when it is 14:00 in Toronto', async () => {
    freezeTime('2026-08-15T14:00:00-04:00');
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('Good afternoon, Sam')).toBeInTheDocument();
  });

  it('says good evening when it is 21:00 in Toronto', async () => {
    freezeTime('2026-08-15T21:00:00-04:00');
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('Good evening, Sam')).toBeInTheDocument();
  });

  // The name has to come out of the users table, not out of the Header's own
  // "Good evening, Sam" default — so rename the primary user and watch the
  // greeting, the balance row and the settlement line all follow.
  it('addresses whoever the users table says the primary member is', async () => {
    fakeSupabase.replaceRows('users', [
      { ...USER_RACHEL },
      { ...USER_SAM, name: 'Alex' },
    ]);
    freezeTime('2026-08-15T08:00:00-04:00');
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('Good morning, Alex')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-me-owes')).getByText('Alex owes')).toBeInTheDocument();
    expect(screen.getByTestId('settlement-status')).toHaveTextContent('ALEX OWES RACHEL');
  });

  it('switches greeting at the 05:00, 12:00 and 17:00 Toronto boundaries', () => {
    const cases: Array<[string, string]> = [
      ['2026-08-15T04:59:00-04:00', 'Good evening'],
      ['2026-08-15T05:00:00-04:00', 'Good morning'],
      ['2026-08-15T11:59:00-04:00', 'Good morning'],
      ['2026-08-15T12:00:00-04:00', 'Good afternoon'],
      ['2026-08-15T16:59:00-04:00', 'Good afternoon'],
      ['2026-08-15T17:00:00-04:00', 'Good evening'],
    ];

    for (const [when, expected] of cases) {
      freezeTime(when);
      expect(getTorontoGreeting()).toBe(expected);
    }
  });
});

describe('Dashboard household balance card', () => {
  it('shows what each member is owed for the selected month', async () => {
    freezeTime();
    await renderScreen(<DashboardScreen />);

    // August: Rachel paid 240 (50/50) + 60 (custom 20) + 80 (personal); Sam
    // paid 100 (50/50) + 50 (custom, all of it owed back).
    const rachelOwes = balanceRow('balance-row-partner-owes');
    expect(within(rachelOwes).getByText('Rachel owes')).toBeInTheDocument();
    expect(within(rachelOwes).getByText('$100.00')).toBeInTheDocument();

    const samOwes = balanceRow('balance-row-me-owes');
    expect(within(samOwes).getByText('Sam owes')).toBeInTheDocument();
    expect(within(samOwes).getByText('$140.00')).toBeInTheDocument();
  });

  it('states that Sam owes Rachel $40.00 for August 2026', async () => {
    freezeTime();
    await renderScreen(<DashboardScreen />);

    expect(screen.getByTestId('settlement-status')).toHaveTextContent('SAM OWES RACHEL');
    expect(screen.getByTestId('settlement-balance')).toHaveTextContent('Balance: $40.00 CAD');
  });

  it('reports all settled up and hides the balance line when the month nets to zero', async () => {
    // Both halves cancel exactly: each partner fronted 100.00 on a 50/50 split,
    // so 50.00 is owed in each direction.
    fakeSupabase.replaceRows('transactions', [
      makeTransaction({
        id: 'txn-aug-balanced-sam',
        date: '2026-08-04',
        item: 'Ramen Lunch',
        category: 'Lunch',
        paid_by: USER_SAM.id,
        total_amount: 100,
        owed_amount: null,
      }),
      makeTransaction({
        id: 'txn-aug-balanced-rachel',
        date: '2026-08-05',
        item: 'Costco Run',
        category: 'Grocery',
        paid_by: USER_RACHEL.id,
        total_amount: 100,
        owed_amount: null,
      }),
    ]);
    freezeTime();
    await renderScreen(<DashboardScreen />);

    expect(within(balanceRow('balance-row-partner-owes')).getByText('$50.00')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-me-owes')).getByText('$50.00')).toBeInTheDocument();
    expect(screen.getByTestId('settlement-status')).toHaveTextContent('ALL SETTLED UP');
    expect(screen.queryByTestId('settlement-balance')).not.toBeInTheDocument();
  });

  it('falls back to placeholder labels and a zero balance when the month cannot be loaded', async () => {
    // The store logs the failure; silence it here so a deliberate failure path
    // does not read as unexpected console noise.
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    fakeSupabase.failAlways('transactions', 'select', 'connection reset');
    freezeTime('2026-08-15T08:00:00-04:00');
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('Good morning, there')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-partner-owes')).getByText('Partner owes')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-me-owes')).getByText('Me owes')).toBeInTheDocument();
    expect(screen.getByTestId('settlement-status')).toHaveTextContent('ALL SETTLED UP');
    expect(screen.queryByTestId('settlement-balance')).not.toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('Dashboard month selection', () => {
  it('labels the header and the balance card with the selected month', async () => {
    freezeTime();
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText('August 2026 overview')).toBeInTheDocument();
    expect(screen.getByTestId('balance-card-month')).toHaveTextContent('August 2026');
  });

  it('loads the picked month and re-derives every total from it', async () => {
    freezeTime();
    const { user } = await renderScreen(<DashboardScreen />);
    expect(within(analyticsHeader()).getByText('$530.00')).toBeInTheDocument();

    // July was never in the store's cache, so the new figures can only come
    // from a fresh fetch of that month.
    fakeSupabase.clearQueryLog();
    await user.click(screen.getByTestId('month-pill-Jul'));
    await settle();

    expect(fakeSupabase.countQueries('transactions', 'select')).toBeGreaterThan(0);
    expect(screen.getByText('July 2026 overview')).toBeInTheDocument();
    expect(screen.getByTestId('balance-card-month')).toHaveTextContent('July 2026');

    // July: Sam paid 180 (50/50), Rachel paid 70 (50/50) — the debt flips.
    expect(within(analyticsHeader()).getByText('$250.00')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-partner-owes')).getByText('$90.00')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-me-owes')).getByText('$35.00')).toBeInTheDocument();
    expect(screen.getByTestId('settlement-status')).toHaveTextContent('RACHEL OWES SAM');
    expect(screen.getByTestId('settlement-balance')).toHaveTextContent('Balance: $55.00 CAD');
  });
});

describe('Dashboard monthly spend and category breakdown', () => {
  it('totals only the selected month, not every month in the database', async () => {
    freezeTime();
    await renderScreen(<DashboardScreen />);

    // The database holds $780.00 across June, July and August; only August's
    // $530.00 belongs to the selected month.
    expect(within(analyticsHeader()).getByText('$530.00')).toBeInTheDocument();
    expect(screen.queryByText('$780.00')).not.toBeInTheDocument();
  });

  it('ranks the rendered category breakdown by this month spend, highest first', async () => {
    freezeTime();
    const { container } = await renderScreen(<DashboardScreen />);

    expect(renderedCategoryOrder(container).slice(0, 5)).toEqual([
      'Grocery', // 240
      'Lunch', //   100
      'Clothes', //  80
      'Dinner', //   60
      'Condo', //    50
    ]);
  });

  it('ranks category performance by the selected month spend, highest first', () => {
    const performance = computeCategoryPerformance(
      [
        makeTransaction({ date: '2026-08-01', category: 'Dinner', total_amount: 60 }),
        makeTransaction({ date: '2026-08-02', category: 'Grocery', total_amount: 240 }),
        makeTransaction({ date: '2026-08-03', category: 'Lunch', total_amount: 100 }),
      ],
      AUGUST,
      CATEGORIES,
      400
    );

    expect(performance.map((p) => p.category.name)).toEqual(['Grocery', 'Lunch', 'Dinner']);
    expect(performance.map((p) => p.monthlySpend)).toEqual([240, 100, 60]);
    // Share of the month's total spend, which the caller passes in.
    expect(performance[0].allocation).toBeCloseTo(60);
  });

  it('drops categories with neither spend this month nor any year-to-date history', () => {
    const performance = computeCategoryPerformance(
      [makeTransaction({ date: '2026-08-02', category: 'Grocery', total_amount: 240 })],
      AUGUST,
      CATEGORIES,
      240
    );

    expect(performance).toHaveLength(1);
    expect(performance[0].category.name).toBe('Grocery');
  });

  it('keeps a category that has no spend this month but does have a year-to-date average', () => {
    const performance = computeCategoryPerformance(
      [
        makeTransaction({ date: '2026-08-02', category: 'Grocery', total_amount: 240 }),
        makeTransaction({ date: '2026-06-11', category: 'Travel', total_amount: 800 }),
      ],
      AUGUST,
      CATEGORIES,
      240
    );

    expect(performance.map((p) => p.category.name)).toEqual(['Grocery', 'Travel']);
    const travel = performance[1];
    expect(travel.monthlySpend).toBe(0);
    // Eight months elapsed by August, so 800 spent in June averages to 100/mo.
    expect(travel.ytdAverage).toBeCloseTo(100);
    expect(travel.allocation).toBe(0);
  });

  it('ignores spend from a previous year when averaging year to date', () => {
    const performance = computeCategoryPerformance(
      [makeTransaction({ date: '2025-06-11', category: 'Travel', total_amount: 800 })],
      AUGUST,
      CATEGORIES,
      0
    );

    expect(performance).toEqual([]);
  });
});

describe('Dashboard realtime subscription', () => {
  it('subscribes to transaction changes on mount and refreshes the month when one arrives', async () => {
    freezeTime();
    await renderScreen(<DashboardScreen />);

    const channel = fakeSupabase.channels.find((c) => c.name === 'public:transactions');
    expect(channel?.subscribed).toBe(true);

    // A write from another device lands in the database and the server pushes
    // the change; the screen should pick it up without any user interaction.
    fakeSupabase.rows('transactions').push(
      makeTransaction({
        id: 'txn-aug-remote',
        date: '2026-08-20',
        item: 'Late Night Snack',
        category: 'Snack',
        paid_by: USER_SAM.id,
        total_amount: 20,
        owed_amount: 0,
      })
    );
    await act(async () => {
      fakeSupabase.emitRealtimeChange('transactions', 'INSERT');
    });
    await settle();

    expect(within(analyticsHeader()).getByText('$550.00')).toBeInTheDocument();
  });

  it('tears the subscription down when the screen unmounts', async () => {
    freezeTime();
    const { unmount } = await renderScreen(<DashboardScreen />);
    expect(fakeSupabase.channels).toHaveLength(1);

    unmount();

    expect(fakeSupabase.channels).toHaveLength(0);
  });
});

describe('Dashboard empty month', () => {
  it('shows the no-spend state when the selected month has no transactions', async () => {
    // June and July stay in the database on purpose: the empty state has to be
    // about August specifically, not about an empty household.
    fakeSupabase.replaceRows('transactions', [
      ...JUL_2026_TRANSACTIONS.map((t) => ({ ...t })),
      ...JUN_2026_TRANSACTIONS.map((t) => ({ ...t })),
    ]);
    freezeTime();
    const { container } = await renderScreen(<DashboardScreen />);

    expect(within(analyticsHeader()).getByText('$0.00')).toBeInTheDocument();
    expect(screen.getByText('No Spend')).toBeInTheDocument();
    expect(renderedCategoryOrder(container)).toHaveLength(CATEGORIES.length);
    expect(screen.getByTestId('settlement-status')).toHaveTextContent('ALL SETTLED UP');
    expect(screen.queryByTestId('settlement-balance')).not.toBeInTheDocument();

    // The household still exists — the month is empty, the app is not.
    expect(screen.getByText('Good afternoon, Sam')).toBeInTheDocument();
    expect(within(balanceRow('balance-row-partner-owes')).getByText('$0.00')).toBeInTheDocument();
  });
});

describe('computeCategoryPerformance edge cases', () => {
  it('returns nothing when there are no categories to rank', () => {
    expect(
      computeCategoryPerformance(
        [makeTransaction({ date: '2026-08-02', category: 'Grocery', total_amount: 240 })],
        AUGUST,
        [],
        240
      )
    ).toEqual([]);
  });

  it('reports a zero allocation rather than dividing by a zero month total', () => {
    const performance = computeCategoryPerformance(
      [makeTransaction({ date: '2026-01-11', category_id: categoryId('Travel'), total_amount: 600 })],
      AUGUST,
      CATEGORIES,
      0
    );

    expect(performance).toHaveLength(1);
    expect(performance[0].allocation).toBe(0);
    expect(Number.isNaN(performance[0].allocation)).toBe(false);
  });
});
