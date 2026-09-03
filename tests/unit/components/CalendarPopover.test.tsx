/**
 * CalendarPopover — the date picker hanging off the Add screen's date field and
 * the tabular view's inline editor.
 *
 * The clock is frozen for every test: the popover asks date-fns for "today",
 * falls back to `new Date()` when nothing is selected, and offers Today /
 * Yesterday presets. The day a click reports is the sharp edge — the app builds
 * its dates at local noon precisely so a picked day never slides backwards, so
 * every assertion below names the exact `yyyy-MM-dd` string expected.
 */
import React from 'react';
import { fireEvent, freezeTime, render, screen, within } from '@harness/test-utils';
import { CalendarPopover } from '@/components/CalendarPopover';

type PopoverProps = React.ComponentProps<typeof CalendarPopover>;

function renderPopover(props: Partial<PopoverProps> = {}) {
  const onSelectDate = jest.fn();
  const onClose = jest.fn();
  const result = render(
    <CalendarPopover
      selectedDate="2026-08-20"
      onSelectDate={onSelectDate}
      onClose={onClose}
      {...props}
    />
  );
  return { onSelectDate, onClose, ...result };
}

function dayKeys(): string[] {
  return screen
    .getAllByTestId(/^calendar-day-/)
    .map((el) => el.getAttribute('data-testid')!.replace('calendar-day-', ''));
}

describe('CalendarPopover', () => {
  beforeEach(() => {
    // Saturday 15 August 2026, local noon in America/Toronto.
    freezeTime('2026-08-15T12:00:00-04:00');
  });

  it('fills a full six-week grid with the tail of the previous month and the head of the next', () => {
    renderPopover();

    const keys = dayKeys();
    expect(keys).toHaveLength(42);
    // August 2026 starts on a Saturday, so the grid opens on Sunday 26 July...
    expect(keys[0]).toBe('2026-07-26');
    // ...and closes on Saturday 5 September.
    expect(keys[41]).toBe('2026-09-05');
    expect(screen.getByTestId('calendar-day-2026-07-26')).toHaveTextContent('26');
    expect(screen.getByTestId('calendar-day-2026-09-05')).toHaveTextContent('5');
  });

  it('names the month it is showing and labels the week columns', () => {
    renderPopover();

    expect(screen.getByText('August 2026')).toBeInTheDocument();
    for (const label of ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it.each([
    ['the first of the month', '2026-08-01'],
    ['a day mid-month', '2026-08-15'],
    ['the last of the month', '2026-08-31'],
    ['a leading day from the previous month', '2026-07-26'],
    ['a trailing day from the next month', '2026-09-05'],
  ])('reports %s as the exact day clicked, with no timezone drift', (_label, key) => {
    const { onSelectDate, onClose } = renderPopover();

    fireEvent.click(screen.getByTestId(`calendar-day-${key}`));

    expect(onSelectDate).toHaveBeenCalledWith(key);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('marks the selected day and marks today with its own dot', () => {
    renderPopover({ selectedDate: '2026-08-20' });

    expect(screen.getByTestId('calendar-selected-day')).toHaveTextContent('20');
    // The dot belongs to today's cell, not to the selected one.
    expect(
      within(screen.getByTestId('calendar-day-2026-08-15')).getByTestId('calendar-today-dot')
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('calendar-day-2026-08-20')).queryByTestId('calendar-today-dot')
    ).not.toBeInTheDocument();
  });

  it('drops the today dot when today is itself the selected day', () => {
    renderPopover({ selectedDate: '2026-08-15' });

    expect(screen.getByTestId('calendar-selected-day')).toHaveTextContent('15');
    expect(screen.queryByTestId('calendar-today-dot')).not.toBeInTheDocument();
  });

  it('marks exactly one day as selected', () => {
    renderPopover({ selectedDate: '2026-08-20' });

    expect(screen.getAllByTestId('calendar-selected-day')).toHaveLength(1);
  });

  it('opens on the month of the selected date rather than on today\'s month', () => {
    renderPopover({ selectedDate: '2026-03-04' });

    expect(screen.getByText('March 2026')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-selected-day')).toHaveTextContent('4');
    // Today is in August, so no dot is on screen at all.
    expect(screen.queryByTestId('calendar-today-dot')).not.toBeInTheDocument();
  });

  it('opens on the current month when no date has been chosen yet', () => {
    renderPopover({ selectedDate: '' });

    expect(screen.getByText('August 2026')).toBeInTheDocument();
    // With nothing selected the fallback is today, which becomes the selection.
    expect(screen.getByTestId('calendar-selected-day')).toHaveTextContent('15');
  });

  it('steps back to the previous month', () => {
    const { onSelectDate } = renderPopover();

    fireEvent.click(screen.getByTestId('calendar-prev-month'));

    expect(screen.getByText('July 2026')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2026-07-01')).toHaveTextContent('1');
    expect(onSelectDate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('calendar-day-2026-07-09'));
    expect(onSelectDate).toHaveBeenCalledWith('2026-07-09');
  });

  it('steps forward to the next month', () => {
    renderPopover();

    fireEvent.click(screen.getByTestId('calendar-next-month'));

    expect(screen.getByText('September 2026')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2026-09-30')).toHaveTextContent('30');
  });

  it('rolls the year over when stepping back past January', () => {
    renderPopover({ selectedDate: '2026-01-10' });

    fireEvent.click(screen.getByTestId('calendar-prev-month'));

    expect(screen.getByText('December 2025')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2025-12-31')).toBeInTheDocument();
  });

  it('returns to the starting month after stepping forward and back', () => {
    renderPopover();

    fireEvent.click(screen.getByTestId('calendar-next-month'));
    fireEvent.click(screen.getByTestId('calendar-prev-month'));

    expect(screen.getByText('August 2026')).toBeInTheDocument();
    expect(dayKeys()).toHaveLength(42);
  });

  it('keeps the selection highlighted after navigating away from its month', () => {
    renderPopover({ selectedDate: '2026-08-20' });

    fireEvent.click(screen.getByTestId('calendar-next-month'));

    // September has no 20 August cell, so nothing is highlighted there.
    expect(screen.queryByTestId('calendar-selected-day')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('calendar-prev-month'));
    expect(screen.getByTestId('calendar-selected-day')).toHaveTextContent('20');
  });

  it('reports the frozen today from the Today preset', () => {
    const { onSelectDate, onClose } = renderPopover({ selectedDate: '2026-03-04' });

    fireEvent.click(screen.getByText('Today'));

    expect(onSelectDate).toHaveBeenCalledWith('2026-08-15');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reports the day before today from the Yesterday preset', () => {
    const { onSelectDate, onClose } = renderPopover();

    fireEvent.click(screen.getByText('Yesterday'));

    expect(onSelectDate).toHaveBeenCalledWith('2026-08-14');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes without picking anything when the backdrop is clicked', () => {
    const { onSelectDate, onClose } = renderPopover();

    fireEvent.click(screen.getByTestId('calendar-backdrop'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectDate).not.toHaveBeenCalled();
  });

  it('closes without picking anything from the Done button', () => {
    const { onSelectDate, onClose } = renderPopover();

    fireEvent.click(screen.getByText('Done'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectDate).not.toHaveBeenCalled();
  });
});
