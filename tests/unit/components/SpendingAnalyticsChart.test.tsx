/**
 * Three views over the same month, all derived from one `transactions` array.
 * The donut arcs themselves are meaningless to assert on, so what is covered
 * here is the arithmetic behind them — which rows count, what each total and
 * share comes to, and where a click sends the user.
 *
 * August 2026 is the fixture month: Grocery 240, Clothes 80, Dinner 60,
 * Lunch 100, Condo 50 — 530.00 in total, with Lunch deliberately overspent
 * against its 50.00 budget.
 */
import React from 'react';
import { freezeTime, render, renderWithUser, screen, within } from '@harness/test-utils';
import { router } from '@harness/mocks/expo-router';
import { SpendingAnalyticsChart } from '@/components/SpendingAnalyticsChart';
import {
  ALL_TRANSACTIONS,
  AUG_2026_TRANSACTIONS,
  CATEGORIES,
  CATEGORY_BUDGETS,
  categoryId,
  makeTransaction,
  USER_RACHEL,
  USER_SAM,
  USERS,
} from '@harness/fixtures';
import type { Transaction } from '@/lib/types';

const AUGUST = new Date(2026, 7, 1, 12, 0, 0);
const JULY = new Date(2026, 6, 1, 12, 0, 0);
/** A month with nothing in it — the fixtures stop at August. */
const SEPTEMBER = new Date(2026, 8, 1, 12, 0, 0);

interface ChartOverrides {
  transactions?: Transaction[];
  selectedDate?: Date;
  isPrivate?: boolean;
  isLoading?: boolean;
  categoryBudgets?: typeof CATEGORY_BUDGETS;
}

function renderChart(overrides: ChartOverrides = {}) {
  return renderWithUser(
    <SpendingAnalyticsChart
      transactions={overrides.transactions ?? AUG_2026_TRANSACTIONS}
      categories={CATEGORIES}
      users={USERS}
      categoryBudgets={overrides.categoryBudgets ?? CATEGORY_BUDGETS}
      selectedDate={overrides.selectedDate ?? AUGUST}
      isPrivate={overrides.isPrivate}
      isLoading={overrides.isLoading}
    />
  );
}

/** The category ids the donut actually drew an arc for, in drawing order. */
function drawnSliceIds(): string[] {
  return Array.from(document.querySelectorAll('[data-testid^="donut-slice-"]')).map((node) =>
    (node.getAttribute('data-testid') ?? '').replace('donut-slice-', '')
  );
}

/** The category ids of the badge cards, in the order they are laid out. */
function cardOrder(prefix: 'category-card-' | 'budget-card-'): string[] {
  return Array.from(document.querySelectorAll(`[data-testid^="${prefix}"]`)).map((node) =>
    (node.getAttribute('data-testid') ?? '').replace(prefix, '')
  );
}

describe('SpendingAnalyticsChart', () => {
  describe('the category donut', () => {
    it('totals every transaction in the selected month into the headline figure', () => {
      renderChart({ transactions: ALL_TRANSACTIONS });

      expect(screen.getByText('$530.00')).toBeInTheDocument();
    });

    it('counts only July when July is the selected month', () => {
      renderChart({ transactions: ALL_TRANSACTIONS, selectedDate: JULY });

      // July holds a 180.00 grocery run and a 70.00 tank of gas.
      expect(screen.getByText('$250.00')).toBeInTheDocument();
      expect(
        within(screen.getByTestId(`category-card-${categoryId('Grocery')}`)).getByText('$180.00')
      ).toBeInTheDocument();
    });

    it('leaves settle-up transfers out of the total and out of the donut', () => {
      const withSettlement = [
        ...AUG_2026_TRANSACTIONS,
        makeTransaction({
          id: 'txn-aug-settle',
          date: '2026-08-31',
          item: 'Settle Up — August 2026',
          category: 'Bank',
          total_amount: 40,
          owed_amount: 0,
        }),
      ];

      renderChart({ transactions: withSettlement });

      expect(screen.getByText('$530.00')).toBeInTheDocument();
      expect(drawnSliceIds()).not.toContain(categoryId('Bank'));
      expect(
        within(screen.getByTestId(`category-card-${categoryId('Bank')}`)).getByText('$0.00')
      ).toBeInTheDocument();
    });

    it('draws one arc per category that was actually spent in', () => {
      renderChart();

      expect(drawnSliceIds()).toEqual([
        categoryId('Grocery'),
        categoryId('Lunch'),
        categoryId('Clothes'),
        categoryId('Dinner'),
        categoryId('Condo'),
      ]);
    });

    it('shows each category total and its share of the month', () => {
      renderChart();

      const grocery = within(screen.getByTestId(`category-card-${categoryId('Grocery')}`));
      expect(grocery.getByText('$240.00')).toBeInTheDocument();
      expect(grocery.getByText('45.3%')).toBeInTheDocument();

      const condo = within(screen.getByTestId(`category-card-${categoryId('Condo')}`));
      expect(condo.getByText('$50.00')).toBeInTheDocument();
      expect(condo.getByText('9.4%')).toBeInTheDocument();
    });

    it('lists the spent categories by size before the untouched ones', () => {
      renderChart();

      const order = cardOrder('category-card-');
      expect(order.slice(0, 5)).toEqual([
        categoryId('Grocery'),
        categoryId('Lunch'),
        categoryId('Clothes'),
        categoryId('Dinner'),
        categoryId('Condo'),
      ]);
      // Everything else falls back to alphabetical order.
      expect(order[5]).toBe(categoryId('Bank'));
      expect(order).toHaveLength(CATEGORIES.length);
    });

    it('replaces the donut centre total with the hovered category', async () => {
      const { user } = renderChart();

      expect(screen.getByText('TOTAL')).toBeInTheDocument();
      expect(screen.getByText('$530')).toBeInTheDocument();

      await user.hover(screen.getByTestId(`category-card-${categoryId('Grocery')}`));

      expect(screen.queryByText('TOTAL')).not.toBeInTheDocument();
      expect(screen.getByText('$240')).toBeInTheDocument();
      expect(screen.getAllByText('45.3%').length).toBeGreaterThan(0);
    });
  });

  describe('budget tracking', () => {
    it('summarises the budget, the spend and what is left', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));

      expect(screen.getByText('Total Budget')).toBeInTheDocument();
      // 500 grocery + 200 dinner + 50 lunch.
      expect(screen.getByText('$750.00')).toBeInTheDocument();
      expect(screen.getByText('Actual Spent')).toBeInTheDocument();
      // Once in the headline, once in the "Actual Spent" summary card.
      expect(screen.getAllByText('$530.00')).toHaveLength(2);
      expect(screen.getByText('Remaining Budget')).toBeInTheDocument();
      expect(screen.getByText('$220.00')).toBeInTheDocument();
    });

    it('marks the overspent category as over budget by the amount it went over', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));

      // Lunch: 100.00 spent against a 50.00 budget.
      const lunch = within(screen.getByTestId(`budget-card-${categoryId('Lunch')}`));
      expect(lunch.getByText('+$50 over')).toBeInTheDocument();
      expect(lunch.getByText('$100.00')).toBeInTheDocument();
      expect(lunch.getByText('Budget: $50')).toBeInTheDocument();
    });

    it('shows the headroom left on a category still inside its budget', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));

      const grocery = within(screen.getByTestId(`budget-card-${categoryId('Grocery')}`));
      expect(grocery.getByText('$260 left')).toBeInTheDocument();
      expect(grocery.getByText('Budget: $500')).toBeInTheDocument();
    });

    it('calls a category with no budget flexible rather than showing it as over', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));

      // Clothes has 80.00 of spend and no budget row at all.
      const clothes = within(screen.getByTestId(`budget-card-${categoryId('Clothes')}`));
      expect(clothes.getByText('No budget set')).toBeInTheDocument();
      expect(clothes.getByText('Flexible')).toBeInTheDocument();
      expect(clothes.getByText('$80.00')).toBeInTheDocument();
      expect(clothes.queryByText(/over$/)).not.toBeInTheDocument();
      expect(clothes.queryByText(/left$/)).not.toBeInTheDocument();
    });

    it('puts the budgeted categories ahead of the unbudgeted ones', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));

      const order = cardOrder('budget-card-');
      expect(order.slice(0, 3)).toEqual([
        categoryId('Grocery'),
        categoryId('Lunch'),
        categoryId('Dinner'),
      ]);
      // Then the unbudgeted ones, biggest spend first.
      expect(order.slice(3, 5)).toEqual([categoryId('Clothes'), categoryId('Condo')]);
    });

    it('flips the summary to over budget when the month outspends every budget', async () => {
      const { user } = renderChart({
        categoryBudgets: CATEGORY_BUDGETS.filter((b) => b.category_id === categoryId('Lunch')),
      });

      await user.click(screen.getByText('Budget Tracking'));

      expect(screen.getByText('Over Budget')).toBeInTheDocument();
      // 530.00 spent against a single 50.00 budget.
      expect(screen.getByText('$480.00')).toBeInTheDocument();
      expect(screen.queryByText('Remaining Budget')).not.toBeInTheDocument();
    });
  });

  describe('the household split', () => {
    it('divides the month between the two users', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Household Split'));

      // Rachel paid 240 + 60 + 80; Sam paid 100 + 50.
      const rachel = within(screen.getByTestId(`split-card-${USER_RACHEL.id}`));
      expect(rachel.getByText('Rachel')).toBeInTheDocument();
      expect(rachel.getByText('$380.00')).toBeInTheDocument();
      expect(rachel.getByText('71.7% of total')).toBeInTheDocument();
      expect(rachel.getByText('Paid for 3 shared transactions • Click to view')).toBeInTheDocument();

      const sam = within(screen.getByTestId(`split-card-${USER_SAM.id}`));
      expect(sam.getByText('$150.00')).toBeInTheDocument();
      expect(sam.getByText('28.3% of total')).toBeInTheDocument();
      expect(sam.getByText('Paid for 2 shared transactions • Click to view')).toBeInTheDocument();
    });

    it('names the month it is splitting', async () => {
      const { user } = renderChart({ selectedDate: JULY, transactions: ALL_TRANSACTIONS });

      await user.click(screen.getByText('Household Split'));

      expect(screen.getByText('Who Paid What This Month (Jul 2026)')).toBeInTheDocument();
    });
  });

  describe('switching between the views', () => {
    it('shows the category badges first and swaps them out for the budget cards', async () => {
      const { user } = renderChart();

      expect(screen.getByTestId(`category-card-${categoryId('Grocery')}`)).toBeInTheDocument();

      await user.click(screen.getByText('Budget Tracking'));

      expect(screen.queryByTestId(`category-card-${categoryId('Grocery')}`)).not.toBeInTheDocument();
      expect(screen.getByTestId(`budget-card-${categoryId('Grocery')}`)).toBeInTheDocument();
    });

    it('swaps the budget cards out for the split cards and back to the donut', async () => {
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));
      await user.click(screen.getByText('Household Split'));

      expect(screen.queryByTestId(`budget-card-${categoryId('Grocery')}`)).not.toBeInTheDocument();
      expect(screen.getByTestId(`split-card-${USER_SAM.id}`)).toBeInTheDocument();

      await user.click(screen.getByText('Categories'));

      expect(screen.queryByTestId(`split-card-${USER_SAM.id}`)).not.toBeInTheDocument();
      expect(screen.getByTestId(`category-card-${categoryId('Grocery')}`)).toBeInTheDocument();
    });

    it('keeps the headline total identical across all three views', async () => {
      const { user } = renderChart();

      expect(screen.getAllByText('$530.00')).toHaveLength(1);

      await user.click(screen.getByText('Household Split'));
      expect(screen.getByText('$530.00')).toBeInTheDocument();

      await user.click(screen.getByText('Budget Tracking'));
      // Once in the headline, once in the "Actual Spent" summary card.
      expect(screen.getAllByText('$530.00')).toHaveLength(2);
    });
  });

  describe('privacy mode', () => {
    it('masks the headline, the donut centre and every category amount', () => {
      renderChart({ isPrivate: true });

      expect(screen.getByText('••••••••')).toBeInTheDocument();
      expect(screen.queryByText('$530.00')).not.toBeInTheDocument();
      expect(screen.queryByText('$530')).not.toBeInTheDocument();

      const grocery = within(screen.getByTestId(`category-card-${categoryId('Grocery')}`));
      expect(grocery.getByText('••••')).toBeInTheDocument();
      expect(grocery.queryByText('$240.00')).not.toBeInTheDocument();
      // Shares are not money, so they stay readable.
      expect(grocery.getByText('45.3%')).toBeInTheDocument();
    });

    it('masks the budget summary while leaving the budget labels readable', async () => {
      const { user } = renderChart({ isPrivate: true });

      await user.click(screen.getByText('Budget Tracking'));

      expect(screen.queryByText('$750.00')).not.toBeInTheDocument();
      expect(screen.queryByText('$220.00')).not.toBeInTheDocument();
      const lunch = within(screen.getByTestId(`budget-card-${categoryId('Lunch')}`));
      expect(lunch.getByText('••••')).toBeInTheDocument();
      expect(lunch.getByText('+$50 over')).toBeInTheDocument();
    });

    it('masks what each user paid in the split view', async () => {
      const { user } = renderChart({ isPrivate: true });

      await user.click(screen.getByText('Household Split'));

      const rachel = within(screen.getByTestId(`split-card-${USER_RACHEL.id}`));
      expect(rachel.getByText('••••••••')).toBeInTheDocument();
      expect(rachel.queryByText('$380.00')).not.toBeInTheDocument();
      expect(rachel.getByText('71.7% of total')).toBeInTheDocument();
    });
  });

  describe('while loading', () => {
    it('shows the loading copy instead of any breakdown', () => {
      renderChart({ isLoading: true });

      expect(screen.getByText('Loading analytics...')).toBeInTheDocument();
      expect(document.querySelectorAll('[data-testid^="category-card-"]')).toHaveLength(0);
      expect(drawnSliceIds()).toHaveLength(0);
    });

    it('still shows the headline total and the view switcher while loading', () => {
      renderChart({ isLoading: true });

      expect(screen.getByText('$530.00')).toBeInTheDocument();
      expect(screen.getByText('Categories')).toBeInTheDocument();
    });
  });

  describe('a month with no transactions', () => {
    it('shows the no-spend donut instead of arcs', () => {
      renderChart({ transactions: ALL_TRANSACTIONS, selectedDate: SEPTEMBER });

      expect(screen.getByText('No Spend')).toBeInTheDocument();
      expect(drawnSliceIds()).toHaveLength(0);
      expect(screen.getByText('TOTAL')).toBeInTheDocument();
      expect(screen.getByText('$0')).toBeInTheDocument();
      // The headline plus one zeroed badge for each of the 19 categories.
      expect(screen.getAllByText('$0.00')).toHaveLength(CATEGORIES.length + 1);
    });

    it('reads every category as 0.0% rather than NaN', () => {
      renderChart({ transactions: ALL_TRANSACTIONS, selectedDate: SEPTEMBER });

      const grocery = within(screen.getByTestId(`category-card-${categoryId('Grocery')}`));
      expect(grocery.getByText('0.0%')).toBeInTheDocument();
      expect(screen.getAllByText('0.0%')).toHaveLength(CATEGORIES.length);
      expect(document.body.textContent).not.toContain('NaN');
    });

    it('reports the whole budget as remaining rather than dividing by zero', async () => {
      const { user } = renderChart({ transactions: ALL_TRANSACTIONS, selectedDate: SEPTEMBER });

      await user.click(screen.getByText('Budget Tracking'));

      expect(screen.getByText('Remaining Budget')).toBeInTheDocument();
      // Both the total budget and the remainder are the full 750.00.
      expect(screen.getAllByText('$750.00')).toHaveLength(2);
      expect(
        within(screen.getByTestId(`budget-card-${categoryId('Grocery')}`)).getByText('$500 left')
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('NaN');
    });

    it('splits an empty month evenly at 0.0% for both users', async () => {
      const { user } = renderChart({ transactions: ALL_TRANSACTIONS, selectedDate: SEPTEMBER });

      await user.click(screen.getByText('Household Split'));

      expect(screen.getAllByText('0.0% of total')).toHaveLength(2);
      expect(screen.getAllByText('$0.00')).toHaveLength(3);
      expect(screen.getAllByText('Paid for 0 shared transactions • Click to view')).toHaveLength(2);
      expect(document.body.textContent).not.toContain('NaN');
    });
  });

  describe('drilling into the transactions list', () => {
    it('navigates to the category filter when a category badge is clicked', async () => {
      freezeTime();
      const { user } = renderChart();

      await user.click(screen.getByTestId(`category-card-${categoryId('Dinner')}`));

      expect(router.navigate).toHaveBeenCalledWith(
        `/transactions?filterCategory=${categoryId('Dinner')}&ts=${Date.now()}`
      );
    });

    it('navigates to the same category filter from the budget view', async () => {
      freezeTime();
      const { user } = renderChart();

      await user.click(screen.getByText('Budget Tracking'));
      await user.click(screen.getByTestId(`budget-card-${categoryId('Lunch')}`));

      expect(router.navigate).toHaveBeenCalledWith(
        `/transactions?filterCategory=${categoryId('Lunch')}&ts=${Date.now()}`
      );
    });

    it('navigates to the payer filter when a split card is clicked', async () => {
      freezeTime();
      const { user } = renderChart();

      await user.click(screen.getByText('Household Split'));
      await user.click(screen.getByTestId(`split-card-${USER_RACHEL.id}`));

      expect(router.navigate).toHaveBeenCalledWith(
        `/transactions?filterUser=${USER_RACHEL.id}&ts=${Date.now()}`
      );
    });

    it('navigates from a category with no spend as readily as one with spend', async () => {
      freezeTime();
      const { user } = renderChart();

      await user.click(screen.getByTestId(`category-card-${categoryId('Travel')}`));

      expect(router.navigate).toHaveBeenCalledWith(
        `/transactions?filterCategory=${categoryId('Travel')}&ts=${Date.now()}`
      );
    });
  });
});
