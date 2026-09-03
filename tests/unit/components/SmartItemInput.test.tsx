/**
 * SmartItemInput is the item-name combobox used by both the Add screen (the
 * 'form' variant) and the inline Tabular editor (the 'table' variant). It
 * suggests merchants the household has used before and, on selection, hands the
 * caller the whole suggestion so the category can be pre-filled too.
 *
 * The component is controlled, so most tests drive it through the `Controlled`
 * wrapper below — otherwise typing would never change the rendered value and
 * the suggestion list could never narrow.
 */
import React from 'react';
import {
  act,
  advanceTimers,
  fireEvent,
  freezeTime,
  render,
  renderWithUser,
  screen,
  within,
} from '@harness/test-utils';
import { SmartItemInput } from '@/components/SmartItemInput';
import { seedAppStore } from '@harness/store-utils';
import { categoryId } from '@harness/fixtures';
import type { MerchantSuggestion } from '@/lib/types';

/**
 * Three merchants with distinct usage counts, so the store's "starts-with
 * first, then contains, each by frequency" ranking is actually exercised.
 */
const SUGGESTIONS: MerchantSuggestion[] = [
  { item: 'Costco Run', category_id: categoryId('Grocery'), count: 9 },
  { item: 'Condo Fee', category_id: categoryId('Condo'), count: 5 },
  { item: 'Sushi Dinner', category_id: categoryId('Dinner'), count: 3 },
];

type ControlledProps = Omit<
  React.ComponentProps<typeof SmartItemInput>,
  'value' | 'onChangeText'
> & {
  initialValue?: string;
  onChangeText?: (text: string) => void;
};

/** Holds the value the way the real screens do, so typing actually sticks. */
function Controlled({ initialValue = '', onChangeText, ...rest }: ControlledProps) {
  const [value, setValue] = React.useState(initialValue);
  return (
    <SmartItemInput
      {...rest}
      value={value}
      onChangeText={(text) => {
        setValue(text);
        onChangeText?.(text);
      }}
    />
  );
}

function input(): HTMLElement {
  return screen.getByTestId('smart-item-input');
}

/** Really moves focus, so a following key press lands on the input. */
function openSuggestions(): void {
  act(() => {
    input().focus();
  });
}

function visibleSuggestionNames(): string[] {
  return screen
    .queryAllByTestId('smart-suggestion-name')
    .map((name) => name.textContent ?? '');
}

describe('SmartItemInput', () => {
  beforeEach(() => {
    seedAppStore({ merchantSuggestions: SUGGESTIONS });
  });

  describe('opening and closing the dropdown', () => {
    it('keeps the dropdown closed until the field is touched', () => {
      render(<Controlled onChangeText={jest.fn()} />);

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
    });

    it('opens the dropdown when the field takes focus', () => {
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      expect(screen.getByText('Costco Run')).toBeInTheDocument();
    });

    it('opens the dropdown again when the user types, after it was dismissed', async () => {
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();
      await user.keyboard('{Escape}');
      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();

      await user.type(input(), 'c');

      expect(screen.getByText('Costco Run')).toBeInTheDocument();
    });

    it('closes the dropdown when the user clicks somewhere else on the page', () => {
      render(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();

      fireEvent.mouseDown(document.body);

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
    });

    it('leaves the dropdown open when the click lands inside the component itself', () => {
      render(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();

      fireEvent.mouseDown(input());

      expect(screen.getByText('Costco Run')).toBeInTheDocument();
    });

    it('shows no dropdown when nothing in the history matches what was typed', async () => {
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);

      await user.type(input(), 'zzz');

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
    });

    it('shows no dropdown when the household has no history at all', () => {
      seedAppStore({ merchantSuggestions: [], transactions: [] });
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
    });
  });

  describe('filtering', () => {
    it('offers the most-used merchants while the field is still empty', () => {
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      expect(visibleSuggestionNames()).toEqual(['Costco Run', 'Condo Fee', 'Sushi Dinner']);
    });

    it('narrows the list to the merchants matching what has been typed', async () => {
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);

      await user.type(input(), 'co');

      expect(visibleSuggestionNames()).toEqual(['Costco Run', 'Condo Fee']);
      expect(screen.queryByText('Sushi Dinner')).not.toBeInTheDocument();
    });

    it('matches regardless of the case that was typed', async () => {
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);

      await user.type(input(), 'SUSHI');

      expect(visibleSuggestionNames()).toEqual(['Sushi Dinner']);
    });

    it('falls back to the loaded transactions when no merchant history has been fetched', async () => {
      // Cold start: fetchMerchantSuggestions has not resolved yet, so the store
      // derives suggestions from the month's transactions instead.
      seedAppStore({ merchantSuggestions: [] });
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);

      await user.type(input(), 'co');

      // Starts-with beats contains: "Winter Coat" only matches inside the word.
      expect(visibleSuggestionNames()).toEqual(['Costco Run', 'Condo Fee', 'Winter Coat']);
    });
  });

  describe('keyboard navigation', () => {
    it('selects the first suggestion after one ArrowDown and Enter', async () => {
      const onSelectSuggestion = jest.fn();
      const onChangeText = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={onChangeText} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowDown}{Enter}');

      expect(onChangeText).toHaveBeenLastCalledWith('Costco Run');
      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[0]);
    });

    it('walks down the list one suggestion per ArrowDown', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[2]);
    });

    it('wraps back to the first suggestion when ArrowDown runs past the end', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[0]);
    });

    it('jumps to the last suggestion when ArrowUp is pressed before anything is highlighted', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowUp}{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[2]);
    });

    it('wraps to the last suggestion when ArrowUp runs off the top of the list', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowUp}{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[2]);
    });

    it('walks back up the list one suggestion per ArrowUp', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[1]);
    });

    it('marks the highlighted suggestion so the user can see where they are', async () => {
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowDown}');

      expect(screen.getByTestId('smart-suggestion-1').className).toContain('bg-slate-900');
      expect(screen.getByTestId('smart-suggestion-0').className).not.toContain('bg-slate-900');
    });

    it('closes the dropdown on Escape without picking anything', async () => {
      const onSelectSuggestion = jest.fn();
      const onChangeText = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={onChangeText} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();
      await user.keyboard('{ArrowDown}');

      await user.keyboard('{Escape}');

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
      expect(onSelectSuggestion).not.toHaveBeenCalled();
      expect(onChangeText).not.toHaveBeenCalled();
    });

    it('drops the highlight when the query changes, so Enter cannot pick a stale row', async () => {
      const onSelectSuggestion = jest.fn();
      const onKeyDown = jest.fn();
      const { user } = renderWithUser(
        <Controlled
          onChangeText={jest.fn()}
          onSelectSuggestion={onSelectSuggestion}
          onKeyDown={onKeyDown}
        />
      );
      openSuggestions();
      await user.keyboard('{ArrowDown}');

      await user.type(input(), 'c');
      await user.keyboard('{Enter}');

      expect(onSelectSuggestion).not.toHaveBeenCalled();
      expect(onKeyDown).toHaveBeenCalled();
    });
  });

  describe('picking with the mouse', () => {
    it('selects a suggestion on mouse down, before the field can lose focus', () => {
      const onSelectSuggestion = jest.fn();
      const onChangeText = jest.fn();
      render(<Controlled onChangeText={onChangeText} onSelectSuggestion={onSelectSuggestion} />);
      openSuggestions();

      // The row listens on mouseDown rather than click on purpose: the input's
      // blur would otherwise close the dropdown before a click ever landed.
      fireEvent.mouseDown(screen.getByTestId('smart-suggestion-1'));

      expect(onChangeText).toHaveBeenLastCalledWith('Condo Fee');
      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[1]);
    });

    it('closes the dropdown once a suggestion has been picked', () => {
      render(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();

      fireEvent.mouseDown(screen.getByTestId('smart-suggestion-0'));

      expect(screen.queryByTestId('smart-suggestion-0')).not.toBeInTheDocument();
    });

    it('puts the picked merchant into the field', () => {
      render(<Controlled onChangeText={jest.fn()} />);
      openSuggestions();

      fireEvent.mouseDown(screen.getByTestId('smart-suggestion-2'));

      expect(input()).toHaveValue('Sushi Dinner');
    });

    it('moves the highlight to whichever suggestion the pointer is over', async () => {
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled onChangeText={jest.fn()} onSelectSuggestion={onSelectSuggestion} />
      );
      openSuggestions();

      fireEvent.mouseEnter(screen.getByTestId('smart-suggestion-2'));
      await user.keyboard('{Enter}');

      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[2]);
    });

    it('still reports the selection when the caller only passes onChangeText', () => {
      const onChangeText = jest.fn();
      render(<Controlled onChangeText={onChangeText} />);
      openSuggestions();

      fireEvent.mouseDown(screen.getByTestId('smart-suggestion-0'));

      expect(onChangeText).toHaveBeenLastCalledWith('Costco Run');
    });
  });

  describe('the category badge', () => {
    it("shows each suggestion's category next to it", () => {
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      const row = screen.getByTestId('smart-suggestion-0');
      expect(within(row).getByText('Grocery')).toBeInTheDocument();
      expect(within(row).getByTestId('icon-cart-outline')).toBeInTheDocument();
    });

    it('gives each suggestion the badge of its own category', () => {
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      expect(within(screen.getByTestId('smart-suggestion-1')).getByText('Condo')).toBeInTheDocument();
      expect(within(screen.getByTestId('smart-suggestion-2')).getByText('Dinner')).toBeInTheDocument();
    });

    it('leaves the badge off a suggestion with no category recorded', () => {
      seedAppStore({ merchantSuggestions: [{ item: 'Mystery Charge', count: 2 }] });
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      const row = screen.getByTestId('smart-suggestion-0');
      expect(within(row).getByText('Mystery Charge')).toBeInTheDocument();
      expect(row.querySelectorAll('[data-icon-name]')).toHaveLength(1);
    });

    it('leaves the badge off when the category is no longer in the household list', () => {
      seedAppStore({
        merchantSuggestions: [{ item: 'Old Merchant', category_id: 'category-deleted', count: 2 }],
      });
      render(<Controlled onChangeText={jest.fn()} />);

      openSuggestions();

      expect(screen.getByText('Old Merchant')).toBeInTheDocument();
      expect(screen.queryByTestId('icon-grid-outline')).not.toBeInTheDocument();
    });
  });

  describe('the clear button', () => {
    it('stays hidden while the field is empty', () => {
      render(<Controlled onChangeText={jest.fn()} />);

      expect(screen.queryByTestId('smart-item-clear')).not.toBeInTheDocument();
    });

    it('appears once the field has something in it', () => {
      render(<Controlled initialValue="Costco Run" onChangeText={jest.fn()} />);

      expect(screen.getByTestId('smart-item-clear')).toBeInTheDocument();
    });

    it('empties the field when it is pressed', async () => {
      const onChangeText = jest.fn();
      const { user } = renderWithUser(
        <Controlled initialValue="Costco Run" onChangeText={onChangeText} />
      );

      await user.click(screen.getByTestId('smart-item-clear'));

      expect(onChangeText).toHaveBeenLastCalledWith('');
      expect(input()).toHaveValue('');
    });

    it('reopens the full suggestion list after clearing', async () => {
      const { user } = renderWithUser(
        <Controlled initialValue="Sushi Dinner" onChangeText={jest.fn()} />
      );

      await user.click(screen.getByTestId('smart-item-clear'));

      expect(visibleSuggestionNames()).toEqual(['Costco Run', 'Condo Fee', 'Sushi Dinner']);
    });
  });

  describe('forwarding keys it does not handle', () => {
    it('forwards a plain key press to the caller', async () => {
      const onKeyDown = jest.fn();
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} onKeyDown={onKeyDown} />);
      openSuggestions();

      await user.keyboard('{Tab}');

      expect(onKeyDown).toHaveBeenCalled();
      expect(onKeyDown.mock.calls[0][0].key).toBe('Tab');
    });

    it('forwards the arrow keys while the dropdown is closed', async () => {
      const onKeyDown = jest.fn();
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} onKeyDown={onKeyDown} />);

      // Never focused, so the dropdown is closed and the arrows belong to the
      // caller — the Tabular grid uses them to move between cells.
      fireEvent.keyDown(input(), { key: 'ArrowDown' });

      expect(onKeyDown.mock.calls[0][0].key).toBe('ArrowDown');
    });

    it('forwards Enter when the dropdown is open but nothing is highlighted', async () => {
      const onKeyDown = jest.fn();
      const onSelectSuggestion = jest.fn();
      const { user } = renderWithUser(
        <Controlled
          onChangeText={jest.fn()}
          onKeyDown={onKeyDown}
          onSelectSuggestion={onSelectSuggestion}
        />
      );
      openSuggestions();

      await user.keyboard('{Enter}');

      expect(onKeyDown.mock.calls[0][0].key).toBe('Enter');
      expect(onSelectSuggestion).not.toHaveBeenCalled();
    });

    it('swallows the arrow keys it uses, so the caller never sees them', async () => {
      const onKeyDown = jest.fn();
      const { user } = renderWithUser(<Controlled onChangeText={jest.fn()} onKeyDown={onKeyDown} />);
      openSuggestions();

      await user.keyboard('{ArrowDown}{ArrowUp}{Escape}');

      expect(onKeyDown).not.toHaveBeenCalled();
    });

    it('reports blur back to the caller after the grace period for clicking a suggestion', async () => {
      freezeTime();
      const onBlur = jest.fn();
      render(<Controlled onChangeText={jest.fn()} onBlur={onBlur} />);
      openSuggestions();

      fireEvent.blur(input());
      await advanceTimers(100);
      expect(onBlur).not.toHaveBeenCalled();

      await advanceTimers(100);
      expect(onBlur).toHaveBeenCalledTimes(1);
    });
  });

  describe('variants', () => {
    it('renders the form variant with its smart-suggestions header', () => {
      render(<Controlled variant="form" onChangeText={jest.fn()} />);

      openSuggestions();

      expect(screen.getByText('Smart Suggestions')).toBeInTheDocument();
      expect(screen.queryByText('Previous Records')).not.toBeInTheDocument();
    });

    it('renders the table variant with its previous-records header and a count', () => {
      render(<Controlled variant="table" onChangeText={jest.fn()} />);

      openSuggestions();

      expect(screen.getByText('Previous Records')).toBeInTheDocument();
      expect(screen.getByText('3 suggestions')).toBeInTheDocument();
      expect(screen.queryByText('Smart Suggestions')).not.toBeInTheDocument();
    });

    it('picks a suggestion the same way in the table variant', () => {
      const onSelectSuggestion = jest.fn();
      const onChangeText = jest.fn();
      render(
        <Controlled
          variant="table"
          onChangeText={onChangeText}
          onSelectSuggestion={onSelectSuggestion}
        />
      );
      openSuggestions();

      fireEvent.mouseDown(screen.getByTestId('smart-suggestion-1'));

      expect(onChangeText).toHaveBeenLastCalledWith('Condo Fee');
      expect(onSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[1]);
    });

    it('offers no clear button in the table variant, where space is tight', () => {
      render(<Controlled variant="table" initialValue="Costco Run" onChangeText={jest.fn()} />);

      expect(screen.queryByTestId('smart-item-clear')).not.toBeInTheDocument();
    });

    it('shows the placeholder it was given in either variant', () => {
      render(<Controlled variant="table" placeholder="Item name" onChangeText={jest.fn()} />);

      expect(screen.getByPlaceholderText('Item name')).toBeInTheDocument();
    });
  });
});
