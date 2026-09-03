/**
 * MonthSelectorBar — the year/month picker above the dashboard, the
 * transactions list and the tabular view.
 *
 * Two things carry real risk here: the range clamping, which stops the bar
 * navigating to months the household has no data for, and the drag-to-scroll
 * guard, which has to swallow the click that ends a drag.
 */
import React from 'react';
import { fireEvent, render, screen } from '@harness/test-utils';
import { seedAppStore } from '@harness/store-utils';
import { MonthSelectorBar } from '@/components/MonthSelectorBar';

/** The store is reset to Aug 2021 .. Sep 2026 before every test (see test/setup.ts). */
const AUGUST_2026 = new Date(2026, 7, 1, 12, 0, 0);

type BarProps = React.ComponentProps<typeof MonthSelectorBar>;

function renderBar(props: Partial<BarProps> = {}) {
  const onSelectMonth = jest.fn();
  const result = render(
    <MonthSelectorBar selectedDate={AUGUST_2026} onSelectMonth={onSelectMonth} {...props} />
  );
  return { onSelectMonth, ...result };
}

/**
 * jsdom's MouseEvent constructor drops `pageX` from its init dict, and the bar
 * measures the drag with exactly that property — so it has to be pinned onto
 * the event object itself.
 */
function mouseEventAt(type: string, pageX: number): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'pageX', { value: pageX });
  return event;
}

/**
 * Replays a press-move-release on a pill. The handlers live on the scrolling
 * row, so firing at the pill exercises the same bubbling path a real drag takes.
 */
function dragOver(pill: HTMLElement, pixels: number): void {
  fireEvent(pill, mouseEventAt('mousedown', 0));
  fireEvent(pill, mouseEventAt('mousemove', pixels));
  fireEvent(pill, mouseEventAt('mouseup', pixels));
}

function textsOf(pattern: RegExp): string[] {
  return screen.getAllByTestId(pattern).map((el) => el.textContent);
}

describe('MonthSelectorBar', () => {
  it('offers one pill per year between the household\'s first and last recorded month', () => {
    renderBar();

    expect(textsOf(/^year-pill-/)).toEqual(['2021', '2022', '2023', '2024', '2025', '2026']);
    expect(screen.queryByTestId('year-pill-2020')).not.toBeInTheDocument();
    expect(screen.queryByTestId('year-pill-2027')).not.toBeInTheDocument();
  });

  it('always lists all twelve months', () => {
    renderBar();

    expect(textsOf(/^month-pill-/)).toEqual([
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]);
  });

  it('picks the 1st of the chosen year at local noon, keeping the month on screen', () => {
    const { onSelectMonth } = renderBar();

    fireEvent.click(screen.getByTestId('year-pill-2023'));

    expect(onSelectMonth).toHaveBeenCalledTimes(1);
    const picked: Date = onSelectMonth.mock.calls[0][0];
    // Local noon, not midnight: a midnight date would slip to the previous day
    // the moment anything formatted it in a different timezone.
    expect(picked).toEqual(new Date(2023, 7, 1, 12, 0, 0));
    expect(picked.getDate()).toBe(1);
    expect(picked.getHours()).toBe(12);
  });

  it('picks the 1st of the chosen month at local noon within the year on screen', () => {
    const { onSelectMonth } = renderBar();

    fireEvent.click(screen.getByTestId('month-pill-Mar'));

    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2026, 2, 1, 12, 0, 0));
  });

  it('clamps forward to the first recorded month when the chosen start year begins later', () => {
    // March is before August 2021, the household's first recorded month.
    const { onSelectMonth } = renderBar({ selectedDate: new Date(2026, 2, 1, 12, 0, 0) });

    fireEvent.click(screen.getByTestId('year-pill-2021'));

    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2021, 7, 1, 12, 0, 0));
  });

  it('clamps back to the last recorded month when the chosen end year stops earlier', () => {
    // November is after September 2026, the household's last recorded month.
    const { onSelectMonth } = renderBar({ selectedDate: new Date(2025, 10, 1, 12, 0, 0) });

    fireEvent.click(screen.getByTestId('year-pill-2026'));

    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2026, 8, 1, 12, 0, 0));
  });

  it('leaves a year untouched when the month on screen is already inside its range', () => {
    const { onSelectMonth } = renderBar({ selectedDate: new Date(2026, 8, 1, 12, 0, 0) });

    fireEvent.click(screen.getByTestId('year-pill-2021'));

    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2021, 8, 1, 12, 0, 0));
  });

  it('disables the months before the first recorded one while the start year is showing', () => {
    const { onSelectMonth } = renderBar({ selectedDate: new Date(2021, 8, 1, 12, 0, 0) });

    const july = screen.getByTestId('month-pill-Jul');
    expect(july).toHaveAttribute('tabindex', '-1');
    expect(july).toHaveStyle({ opacity: 0.5 });

    fireEvent.click(july);
    expect(onSelectMonth).not.toHaveBeenCalled();

    // August is the boundary itself and stays selectable.
    const august = screen.getByTestId('month-pill-Aug');
    expect(august).toHaveAttribute('tabindex', '0');
    fireEvent.click(august);
    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2021, 7, 1, 12, 0, 0));
  });

  it('disables the months after the last recorded one while the end year is showing', () => {
    const { onSelectMonth } = renderBar({ selectedDate: new Date(2026, 0, 1, 12, 0, 0) });

    for (const name of ['Oct', 'Nov', 'Dec']) {
      expect(screen.getByTestId(`month-pill-${name}`)).toHaveAttribute('tabindex', '-1');
    }

    fireEvent.click(screen.getByTestId('month-pill-Nov'));
    expect(onSelectMonth).not.toHaveBeenCalled();

    // September is the boundary itself and stays selectable.
    fireEvent.click(screen.getByTestId('month-pill-Sep'));
    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2026, 8, 1, 12, 0, 0));
  });

  it('keeps every month selectable in a year between the two bounds', () => {
    renderBar({ selectedDate: new Date(2023, 5, 1, 12, 0, 0) });

    for (const pill of screen.getAllByTestId(/^month-pill-/)) {
      expect(pill).toHaveAttribute('tabindex', '0');
    }
  });

  it('marks the year and the month that are currently showing', () => {
    const { container } = renderBar({ selectedDate: new Date(2024, 10, 1, 12, 0, 0) });

    const selectedYears = container.querySelectorAll('[data-selected-year="true"]');
    expect(selectedYears).toHaveLength(1);
    expect(selectedYears[0]).toHaveTextContent('2024');

    const selectedMonths = container.querySelectorAll('[data-selected-month="true"]');
    expect(selectedMonths).toHaveLength(1);
    expect(selectedMonths[0]).toHaveTextContent('Nov');
  });

  it('prefers the bounds passed as props over the ones in the store', () => {
    const { onSelectMonth } = renderBar({
      selectedDate: new Date(2025, 0, 1, 12, 0, 0),
      startYear: 2024,
      startMonth: 3,
      endYear: 2025,
      endMonth: 6,
    });

    expect(textsOf(/^year-pill-/)).toEqual(['2024', '2025']);
    // 2025 is now the end year, so July onwards is out of range.
    expect(screen.getByTestId('month-pill-Jul')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('month-pill-Jun')).toHaveAttribute('tabindex', '0');

    // ...and January is before March 2024, so picking 2024 clamps forward.
    fireEvent.click(screen.getByTestId('year-pill-2024'));
    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2024, 2, 1, 12, 0, 0));
  });

  it('follows the store when only some of the bounds are given as props', () => {
    seedAppStore({ dateBounds: { startYear: 2019, startMonth: 5, endYear: 2026, endMonth: 9 } });
    renderBar({ startYear: 2022 });

    expect(textsOf(/^year-pill-/)).toEqual(['2022', '2023', '2024', '2025', '2026']);
  });

  it('ignores the click that ends a drag across the year row', () => {
    const { onSelectMonth } = renderBar();

    // 20px of travel is 30 after the 1.5x multiplier — well past the 4px guard.
    const pill = screen.getByTestId('year-pill-2023');
    dragOver(pill, 20);
    fireEvent.click(pill);

    expect(onSelectMonth).not.toHaveBeenCalled();
  });

  it('ignores the click that ends a drag across the month row', () => {
    const { onSelectMonth } = renderBar();

    const pill = screen.getByTestId('month-pill-Feb');
    dragOver(pill, 20);
    fireEvent.click(pill);

    expect(onSelectMonth).not.toHaveBeenCalled();
  });

  it('still selects when the pointer wobbled less than the drag threshold', () => {
    const { onSelectMonth } = renderBar();

    // 2px of travel is 3 after the multiplier, which stays under the guard.
    const pill = screen.getByTestId('year-pill-2023');
    dragOver(pill, 2);
    fireEvent.click(pill);

    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2023, 7, 1, 12, 0, 0));
  });

  it('selects again on the press that follows a drag', () => {
    const { onSelectMonth } = renderBar();

    const pill = screen.getByTestId('year-pill-2022');
    dragOver(pill, 20);
    fireEvent.click(pill);
    expect(onSelectMonth).not.toHaveBeenCalled();

    // A fresh press restarts the gesture, so the next click is a real tap.
    dragOver(pill, 0);
    fireEvent.click(pill);
    expect(onSelectMonth).toHaveBeenCalledWith(new Date(2022, 7, 1, 12, 0, 0));
  });
});
