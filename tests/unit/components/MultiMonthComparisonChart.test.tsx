/**
 * Unlike the other charts this one owns its data: it calls
 * `api.getMultiMonthSummary` itself and buckets the rows into six trailing
 * months. So the tests drive it through the real api layer against the fake
 * database, and assert on the buckets — labels, totals, the month-over-month
 * and vs-average comparisons — rather than on the bars drawn from them.
 *
 * The seeded database holds June 2026 (255.00), July 2026 (250.00) and
 * August 2026 (530.00); March to May are empty, which is what makes the
 * benchmark arithmetic worth checking.
 */
import React from 'react';
import { render, renderScreen, screen, settle, within } from '@harness/test-utils';
import { fakeSupabase } from '@harness/fake-supabase';
import { MultiMonthComparisonChart } from '@/components/MultiMonthComparisonChart';
import { CATEGORIES, categoryId } from '@harness/fixtures';

const AUGUST = new Date(2026, 7, 1, 12, 0, 0);
const JULY = new Date(2026, 6, 1, 12, 0, 0);

function renderChart(props: Partial<React.ComponentProps<typeof MultiMonthComparisonChart>> = {}) {
  return renderScreen(
    <MultiMonthComparisonChart
      selectedDate={props.selectedDate ?? AUGUST}
      categories={props.categories ?? CATEGORIES}
      isPrivate={props.isPrivate}
      onSelectMonth={props.onSelectMonth}
    />
  );
}

/** The month keys the chart bucketed into, oldest first. */
function renderedMonthKeys(): string[] {
  return Array.from(document.querySelectorAll('[data-testid^="month-bar-"]')).map((node) =>
    (node.getAttribute('data-testid') ?? '').replace('month-bar-', '')
  );
}

describe('MultiMonthComparisonChart', () => {
  describe('the six-month buckets', () => {
    it('renders one bucket per trailing month, ending on the selected one', async () => {
      await renderChart();

      expect(renderedMonthKeys()).toEqual([
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
        '2026-08',
      ]);
      expect(screen.getByText('Mar 2026')).toBeInTheDocument();
      expect(screen.getByText('Aug 2026')).toBeInTheDocument();
    });

    it('totals each bucket from the rows the api returned', async () => {
      await renderChart();

      // Amounts are shown in thousands to one decimal.
      expect(within(screen.getByTestId('month-bar-2026-08')).getByText('$0.5k')).toBeInTheDocument();
      expect(within(screen.getByTestId('month-bar-2026-07')).getByText('$0.3k')).toBeInTheDocument();
      expect(within(screen.getByTestId('month-bar-2026-06')).getByText('$0.3k')).toBeInTheDocument();
      expect(within(screen.getByTestId('month-bar-2026-03')).getByText('$0.0k')).toBeInTheDocument();
    });

    it('headlines the selected month total and the six-month average', async () => {
      await renderChart();

      // 530.00 in August; (0 + 0 + 0 + 255 + 250 + 530) / 6 = 172.50.
      expect(screen.getByText('$530.00')).toBeInTheDocument();
      expect(screen.getByText('Aug 2026 • 6M Avg $173/mo')).toBeInTheDocument();
      expect(screen.getByText('6M Avg: $173 • Peak: $530')).toBeInTheDocument();
    });

    it('compares the selected month against the one before it', async () => {
      await renderChart();

      // 530.00 against July's 250.00.
      expect(screen.getByText('112.0% (+$280) vs previous month')).toBeInTheDocument();
    });

    it('compares the selected month against the six-month average', async () => {
      await renderChart();

      // 530.00 against an average of 172.50.
      expect(screen.getByText('207.2% above 6M average')).toBeInTheDocument();
    });

    it('excludes settle-up transfers from the buckets', async () => {
      // A settlement is an internal transfer, not spending, so August's total
      // must not move even though the row is in the fetched range.
      fakeSupabase.rows('transactions').push({
        id: 'txn-aug-settle',
        date: '2026-08-31',
        item: 'Settle Up — August 2026',
        category_id: categoryId('Bank'),
        paid_by: 'user-sam',
        account_id: 'account-sam-avion',
        total_amount: 40,
        owed_amount: 0,
        notes: null,
        created_at: '2026-08-31T12:00:00.000Z',
        updated_at: '2026-08-31T12:00:00.000Z',
      });

      await renderChart();

      expect(screen.getByText('$530.00')).toBeInTheDocument();
    });

    it('masks the amounts but keeps the month labels in privacy mode', async () => {
      await renderChart({ isPrivate: true });

      expect(screen.getByText('••••••••')).toBeInTheDocument();
      expect(screen.queryByText('$530.00')).not.toBeInTheDocument();
      expect(within(screen.getByTestId('month-bar-2026-08')).getByText('••••')).toBeInTheDocument();
      expect(screen.getByText('Aug 2026')).toBeInTheDocument();
    });
  });

  describe('the category shifts tab', () => {
    it('swaps the bars for a per-category comparison against the six-month average', async () => {
      const { user } = await renderChart();

      await user.click(screen.getByText('Category Shifts'));

      expect(renderedMonthKeys()).toHaveLength(0);
      const grocery = within(screen.getByTestId(`category-shift-${categoryId('Grocery')}`));
      // 240.00 in August against (210 + 180 + 240) / 6 = 105.00.
      expect(grocery.getByText('$240')).toBeInTheDocument();
      expect(grocery.getByText('$105')).toBeInTheDocument();
      expect(grocery.getByText('+$135 ▲')).toBeInTheDocument();
    });

    it('lists only the categories with current or historical spend, biggest first', async () => {
      const { user } = await renderChart();

      await user.click(screen.getByText('Category Shifts'));

      const listed = Array.from(
        document.querySelectorAll('[data-testid^="category-shift-"]')
      ).map((node) => (node.getAttribute('data-testid') ?? '').replace('category-shift-', ''));

      expect(listed).toEqual([
        categoryId('Grocery'),
        categoryId('Lunch'),
        categoryId('Clothes'),
        categoryId('Dinner'),
        categoryId('Condo'),
        categoryId('Entertainment'),
        categoryId('Gas'),
      ]);
    });

    it('shows a category that has fallen away as a downward shift', async () => {
      const { user } = await renderChart();

      await user.click(screen.getByText('Category Shifts'));

      // Gas was only bought in July: nothing in August against a 11.67 average.
      const gas = within(screen.getByTestId(`category-shift-${categoryId('Gas')}`));
      expect(gas.getByText('$0')).toBeInTheDocument();
      expect(gas.getByText('-$12 ▼')).toBeInTheDocument();
    });

    it('goes back to the trend bars when the trend tab is chosen again', async () => {
      const { user } = await renderChart();

      await user.click(screen.getByText('Category Shifts'));
      await user.click(screen.getByText('6-Month Trend'));

      expect(renderedMonthKeys()).toHaveLength(6);
      expect(
        document.querySelectorAll('[data-testid^="category-shift-"]')
      ).toHaveLength(0);
    });
  });

  describe('picking a month', () => {
    it('reports the first of the clicked month back to the caller', async () => {
      const onSelectMonth = jest.fn();
      const { user } = await renderChart({ onSelectMonth });

      await user.click(screen.getByTestId('month-bar-2026-06'));

      expect(onSelectMonth).toHaveBeenCalledTimes(1);
      expect(onSelectMonth).toHaveBeenCalledWith(new Date(2026, 5, 1, 12, 0, 0));
    });

    it('reports an empty month just as readily as one with spend', async () => {
      const onSelectMonth = jest.fn();
      const { user } = await renderChart({ onSelectMonth });

      await user.click(screen.getByTestId('month-bar-2026-04'));

      expect(onSelectMonth).toHaveBeenCalledWith(new Date(2026, 3, 1, 12, 0, 0));
    });

    it('does not blow up when no month handler was supplied', async () => {
      const { user } = await renderChart({ onSelectMonth: undefined });

      await user.click(screen.getByTestId('month-bar-2026-08'));

      expect(screen.getByText('$530.00')).toBeInTheDocument();
    });
  });

  describe('loading', () => {
    it('shows the loading copy until the fetch resolves', async () => {
      render(<MultiMonthComparisonChart selectedDate={AUGUST} categories={CATEGORIES} />);

      expect(screen.getByText('Loading multi-month comparison...')).toBeInTheDocument();
      expect(renderedMonthKeys()).toHaveLength(0);

      await settle();

      expect(screen.queryByText('Loading multi-month comparison...')).not.toBeInTheDocument();
      expect(renderedMonthKeys()).toHaveLength(6);
    });

    it('keeps the header and tab switcher visible while loading', async () => {
      render(<MultiMonthComparisonChart selectedDate={AUGUST} categories={CATEGORIES} />);

      expect(screen.getByText('Historical 6-Month Comparison')).toBeInTheDocument();
      expect(screen.getByText('6-Month Trend')).toBeInTheDocument();

      await settle();
    });
  });

  describe('when the fetch fails', () => {
    it('stays on screen with no buckets rather than crashing', async () => {
      // The component logs the failure and leaves historyData empty; the console
      // is silenced so the expected log does not read as a test failure.
      const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
      fakeSupabase.failAlways('transactions', 'select', 'network down');

      await renderChart();

      expect(screen.getByText('Historical 6-Month Comparison')).toBeInTheDocument();
      expect(screen.queryByText('Loading multi-month comparison...')).not.toBeInTheDocument();
      expect(renderedMonthKeys()).toHaveLength(0);
      expect(logged).toHaveBeenCalled();
    });

    it('falls back to zeroed benchmarks instead of NaN', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      fakeSupabase.failAlways('transactions', 'select', 'network down');

      await renderChart();

      expect(screen.getByText('$0.00')).toBeInTheDocument();
      expect(screen.getByText('0.0% below 6M average')).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('NaN');
    });

    it('recovers on the next month change once the database is healthy again', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      fakeSupabase.failNext('transactions', 'select', 'network down');

      const { rerender } = await renderChart();
      expect(renderedMonthKeys()).toHaveLength(0);

      rerender(<MultiMonthComparisonChart selectedDate={JULY} categories={CATEGORIES} />);
      await settle();

      expect(renderedMonthKeys()).toHaveLength(6);
      expect(screen.getByText('$250.00')).toBeInTheDocument();
    });
  });

  describe('when the selected month changes', () => {
    it('refetches and rebuckets around the new month', async () => {
      const { rerender } = await renderChart();
      expect(screen.getByText('$530.00')).toBeInTheDocument();

      rerender(<MultiMonthComparisonChart selectedDate={JULY} categories={CATEGORIES} />);
      await settle();

      expect(renderedMonthKeys()).toEqual([
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
      ]);
      // July becomes the current month: 250.00, against June's 255.00.
      expect(screen.getByText('$250.00')).toBeInTheDocument();
      expect(screen.getByText('2.0% (-$5) vs previous month')).toBeInTheDocument();
    });

    it('really goes back to the database rather than reusing the previous window', async () => {
      const { rerender } = await renderChart();
      fakeSupabase.clearQueryLog();

      rerender(<MultiMonthComparisonChart selectedDate={JULY} categories={CATEGORIES} />);
      await settle();

      expect(fakeSupabase.countQueries('transactions', 'select')).toBeGreaterThan(0);
    });
  });
});
