/**
 * CategoryPickerModal — the "All Categories" sheet the Add screen opens when the
 * frequent-category shortcuts on the form are not enough.
 *
 * The behaviour that matters: every category the household has is reachable
 * through exactly one group, the search narrows the groups down live, and both
 * the pill and the backdrop hand control back to the caller.
 */
import React from 'react';
import { renderWithUser, screen, within } from '@harness/test-utils';
import {
  CATEGORY_GROUPS,
  CategoryPickerModal,
  FREQUENT_CATEGORY_NAMES,
} from '@/components/CategoryPickerModal';
import { CATEGORIES, categoryId, type CategoryName } from '@harness/fixtures';
import type { Category } from '@/lib/types';

type ModalProps = React.ComponentProps<typeof CategoryPickerModal>;

function renderPicker(props: Partial<ModalProps> = {}) {
  const onSelectCategory = jest.fn();
  const onClose = jest.fn();
  const { user, ...result } = renderWithUser(
    <CategoryPickerModal
      visible
      categories={CATEGORIES}
      selectedCategoryId=""
      onSelectCategory={onSelectCategory}
      onClose={onClose}
      {...props}
    />
  );
  return { user, onSelectCategory, onClose, ...result };
}

function searchBox(): HTMLElement {
  return screen.getByPlaceholderText(/Search categories/);
}

function optionNames(): string[] {
  return screen.getAllByTestId(/^category-option-/).map((el) => el.textContent ?? '');
}

/**
 * Scopes a query to one group: the heading's row and the pill grid are the two
 * children of the group container, so climbing twice from the label lands on it.
 */
function optionNamesUnder(groupName: string): string[] {
  const group = screen.getByText(groupName).parentElement!.parentElement!;
  return within(group)
    .getAllByTestId(/^category-option-/)
    .map((el) => el.textContent ?? '');
}

function visibleGroupNames(): string[] {
  return CATEGORY_GROUPS.map((g) => g.name).filter((name) => screen.queryByText(name) !== null);
}

describe('CategoryPickerModal', () => {
  it('renders nothing while it is hidden', () => {
    const { rerender } = renderPicker({ visible: false });

    expect(screen.queryByText('All Categories')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId(/^category-option-/)).toHaveLength(0);

    rerender(
      <CategoryPickerModal
        visible
        categories={CATEGORIES}
        selectedCategoryId=""
        onSelectCategory={jest.fn()}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByText('All Categories')).toBeInTheDocument();
  });

  it('offers every category the household has, once each', () => {
    renderPicker();

    const names = optionNames();
    expect(names).toHaveLength(CATEGORIES.length);
    expect([...names].sort()).toEqual(CATEGORIES.map((c) => c.name).sort());
  });

  it('files each category under its group heading', () => {
    renderPicker();

    expect(visibleGroupNames()).toEqual([
      'Food & Dining',
      'Home & Utilities',
      'Transport & Travel',
      'Shopping & Lifestyle',
      'Financial & Other',
    ]);
    // Pills follow the order of the `categories` prop (alphabetical from the
    // API), not the order the group happens to list its names in.
    expect(optionNamesUnder('Food & Dining')).toEqual(['Dinner', 'Grocery', 'Lunch', 'Snack']);
    expect(optionNamesUnder('Financial & Other')).toEqual(['Bank', 'Other']);
  });

  it('reports the tapped category and closes', async () => {
    const { user, onSelectCategory, onClose } = renderPicker();

    await user.click(screen.getByTestId(`category-option-${categoryId('Dinner')}`));

    expect(onSelectCategory).toHaveBeenCalledTimes(1);
    expect(onSelectCategory).toHaveBeenCalledWith(categoryId('Dinner'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('marks only the category currently in use with a check', () => {
    renderPicker({ selectedCategoryId: categoryId('Lunch') });

    expect(screen.getAllByTestId('icon-checkmark-circle')).toHaveLength(1);
    expect(
      within(screen.getByTestId(`category-option-${categoryId('Lunch')}`)).getByTestId(
        'icon-checkmark-circle'
      )
    ).toBeInTheDocument();
  });

  it('marks nothing when the transaction has no category yet', () => {
    renderPicker({ selectedCategoryId: '' });

    expect(screen.queryByTestId('icon-checkmark-circle')).not.toBeInTheDocument();
  });

  it('narrows the list to the categories matching what is typed', async () => {
    const { user } = renderPicker();

    await user.type(searchBox(), 'gro');

    expect(optionNames()).toEqual(['Grocery']);
    expect(visibleGroupNames()).toEqual(['Food & Dining']);
  });

  it('matches a search regardless of case', async () => {
    const { user } = renderPicker();

    await user.type(searchBox(), 'HYDRO');

    expect(optionNames()).toEqual(['Hydro & Water']);
    expect(visibleGroupNames()).toEqual(['Home & Utilities']);
  });

  it('keeps every category whose name merely contains the search text', async () => {
    const { user } = renderPicker();

    await user.type(searchBox(), 'o');

    // A substring match, not a prefix one — "Condo" and "Phone" qualify too,
    // and the survivors stay grouped in the order the groups are declared.
    expect(optionNames()).toEqual([
      'Grocery',
      'Condo',
      'Home',
      'Hydro & Water',
      'Phone',
      'Transport',
      'Clothes',
      'Cosmetics',
      'Electronic',
      'Other',
    ]);
    expect(optionNames()).not.toContain('Lunch');
  });

  it('still selects the right category after the list has been filtered', async () => {
    const { user, onSelectCategory, onClose } = renderPicker();

    await user.type(searchBox(), 'phon');
    await user.click(screen.getByTestId(`category-option-${categoryId('Phone')}`));

    expect(onSelectCategory).toHaveBeenCalledWith(categoryId('Phone'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('names the failed search when nothing matches', async () => {
    const { user } = renderPicker();

    await user.type(searchBox(), 'zzz');

    expect(screen.queryAllByTestId(/^category-option-/)).toHaveLength(0);
    expect(screen.getByText(/No category matches/)).toHaveTextContent(
      'No category matches "zzz"'
    );
  });

  it('puts the whole list back when the search is cleared', async () => {
    const { user } = renderPicker();

    await user.type(searchBox(), 'zzz');
    await user.click(screen.getByTestId('category-picker-clear-search'));

    expect(optionNames()).toHaveLength(CATEGORIES.length);
    // The clear affordance only exists while there is something to clear.
    expect(screen.queryByTestId('category-picker-clear-search')).not.toBeInTheDocument();
  });

  it('shows the empty state when the household has no categories at all', () => {
    renderPicker({ categories: [] });

    expect(screen.getByText(/No category matches/)).toBeInTheDocument();
    expect(screen.queryAllByTestId(/^category-option-/)).toHaveLength(0);
  });

  it('leaves out a category that belongs to no group', () => {
    const ungrouped: Category = {
      id: 'category-pets',
      name: 'Pets',
      created_at: '2021-08-01T00:00:00.000Z',
    };
    renderPicker({ categories: [...CATEGORIES, ungrouped] });

    expect(screen.queryByText('Pets')).not.toBeInTheDocument();
    expect(optionNames()).toHaveLength(CATEGORIES.length);
  });

  it('offers every frequent-category shortcut as a selectable option', () => {
    renderPicker();

    for (const name of FREQUENT_CATEGORY_NAMES) {
      const option = screen.getByTestId(`category-option-${categoryId(name as CategoryName)}`);
      expect(option).toHaveTextContent(name);
    }
  });

  it('closes from the header button without picking a category', async () => {
    const { user, onSelectCategory, onClose } = renderPicker();

    await user.click(screen.getByTestId('category-picker-close'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectCategory).not.toHaveBeenCalled();
  });

  it('closes when the backdrop behind the sheet is tapped', async () => {
    const { user, onSelectCategory, onClose } = renderPicker();

    await user.click(screen.getByTestId('category-picker-backdrop'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectCategory).not.toHaveBeenCalled();
  });
});
