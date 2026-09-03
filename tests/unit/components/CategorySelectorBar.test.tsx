/**
 * CategorySelectorBar — the horizontal chip row that filters the transactions
 * list. It renders the shared QUICK_FILTERS list, reports the tapped chip
 * upwards, and scrolls itself with the < > buttons.
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@harness/test-utils';
import { CategorySelectorBar } from '@/components/CategorySelectorBar';
import { CATEGORY_META, QUICK_FILTERS } from '@/lib/constants';

type BarProps = React.ComponentProps<typeof CategorySelectorBar>;

function renderBar(props: Partial<BarProps> = {}) {
  const onSelectFilter = jest.fn();
  const result = render(
    <CategorySelectorBar selectedFilter="All" onSelectFilter={onSelectFilter} {...props} />
  );
  return { onSelectFilter, ...result };
}

/**
 * jsdom implements neither scrollBy nor layout, so the quick-scroll buttons
 * need the method stubbed on the very node the bar scrolls — the ScrollView's
 * own DOM node, which is what `getScrollableNode()` hands back.
 */
function stubScrolling(): jest.Mock {
  const scrollBy = jest.fn();
  (screen.getByTestId('category-filter-scroll') as any).scrollBy = scrollBy;
  return scrollBy;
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

/** Replays a press-move-release; the handlers sit on the scrolling row above the chip. */
function dragOver(chip: HTMLElement, pixels: number): void {
  fireEvent(chip, mouseEventAt('mousedown', 0));
  fireEvent(chip, mouseEventAt('mousemove', pixels));
  fireEvent(chip, mouseEventAt('mouseup', pixels));
}

function iconColorOf(chip: string, icon: string): string | null {
  return within(screen.getByTestId(`category-filter-${chip}`))
    .getByTestId(`icon-${icon}`)
    .getAttribute('data-icon-color');
}

describe('CategorySelectorBar', () => {
  it('renders one chip per quick filter, led by the All reset', () => {
    renderBar();

    const labels = screen.getAllByTestId(/^category-filter-(?!scroll)/).map((el) => el.textContent);
    expect(labels).toEqual(QUICK_FILTERS);
    expect(labels[0]).toBe('All');
  });

  it('reports the category a user taps', () => {
    const { onSelectFilter } = renderBar();

    fireEvent.click(screen.getByTestId('category-filter-Dinner'));

    expect(onSelectFilter).toHaveBeenCalledTimes(1);
    expect(onSelectFilter).toHaveBeenCalledWith('Dinner');
  });

  it('reports a category whose name contains punctuation unchanged', () => {
    const { onSelectFilter } = renderBar();

    fireEvent.click(screen.getByTestId('category-filter-Hydro & Water'));

    expect(onSelectFilter).toHaveBeenCalledWith('Hydro & Water');
  });

  it('reports All when the user clears an active category filter', () => {
    const { onSelectFilter } = renderBar({ selectedFilter: 'Grocery' });

    fireEvent.click(screen.getByTestId('category-filter-All'));

    expect(onSelectFilter).toHaveBeenCalledWith('All');
  });

  it('reports the same category again when the active chip is tapped', () => {
    const { onSelectFilter } = renderBar({ selectedFilter: 'Grocery' });

    fireEvent.click(screen.getByTestId('category-filter-Grocery'));

    expect(onSelectFilter).toHaveBeenCalledWith('Grocery');
  });

  it('whitens the active chip\'s icon and leaves the rest in their category colour', () => {
    renderBar({ selectedFilter: 'Grocery' });

    expect(iconColorOf('Grocery', 'cart-outline')).toBe('#FFFFFF');
    expect(iconColorOf('Lunch', 'fast-food-outline')).toBe(CATEGORY_META['Lunch'].color);
    expect(iconColorOf('All', 'grid-outline')).toBe('#64748B');
  });

  it('whitens the All chip\'s icon while no category filter is active', () => {
    renderBar({ selectedFilter: 'All' });

    expect(iconColorOf('All', 'grid-outline')).toBe('#FFFFFF');
    expect(iconColorOf('Dinner', 'restaurant-outline')).toBe(CATEGORY_META['Dinner'].color);
  });

  it('falls back to the Other icon for a filter with no metadata of its own', () => {
    renderBar();

    // Every quick filter must still render an icon, even one CATEGORY_META
    // never got an entry for.
    for (const chip of QUICK_FILTERS) {
      const meta = chip === 'All' ? { icon: 'grid-outline' } : CATEGORY_META[chip] ?? CATEGORY_META['Other'];
      expect(
        within(screen.getByTestId(`category-filter-${chip}`)).getByTestId(`icon-${meta.icon}`)
      ).toBeInTheDocument();
    }
  });

  it('ignores the tap that ends a drag across the chip row', () => {
    const { onSelectFilter } = renderBar();

    // 40px of travel is 60 after the 1.5x multiplier — well past the 4px guard.
    const chip = screen.getByTestId('category-filter-Dinner');
    dragOver(chip, 40);
    fireEvent.click(chip);

    expect(onSelectFilter).not.toHaveBeenCalled();
  });

  it('accepts the very next tap after swallowing one that ended a drag', () => {
    const { onSelectFilter } = renderBar();

    const chip = screen.getByTestId('category-filter-Dinner');
    dragOver(chip, 40);
    fireEvent.click(chip);
    fireEvent.click(chip);

    expect(onSelectFilter).toHaveBeenCalledTimes(1);
    expect(onSelectFilter).toHaveBeenCalledWith('Dinner');
  });

  it('still selects when the pointer wobbled less than the drag threshold', () => {
    const { onSelectFilter } = renderBar();

    // 2px of travel is 3 after the multiplier, which stays under the guard.
    const chip = screen.getByTestId('category-filter-Snack');
    dragOver(chip, 2);
    fireEvent.click(chip);

    expect(onSelectFilter).toHaveBeenCalledWith('Snack');
  });

  it('scrolls the chip row right without changing the filter', () => {
    const { onSelectFilter } = renderBar();
    const scrollBy = stubScrolling();

    fireEvent.click(screen.getByTestId('category-filter-scroll-right'));

    expect(scrollBy).toHaveBeenCalledWith({ left: 260, behavior: 'smooth' });
    expect(onSelectFilter).not.toHaveBeenCalled();
  });

  it('scrolls the chip row left without changing the filter', () => {
    const { onSelectFilter } = renderBar();
    const scrollBy = stubScrolling();

    fireEvent.click(screen.getByTestId('category-filter-scroll-left'));

    expect(scrollBy).toHaveBeenCalledWith({ left: -260, behavior: 'smooth' });
    expect(onSelectFilter).not.toHaveBeenCalled();
  });
});
