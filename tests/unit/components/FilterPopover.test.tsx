/**
 * The transactions filter popover: three independent multi-selects (paid-by,
 * accounts, categories) plus a search box and a clear-all.
 *
 * The component is fully controlled — it never holds the selection itself — so
 * every test asserts on the callback it fires and on what a given selection
 * renders, not on internal state.
 */
import React from 'react';
import { render, renderWithUser, screen, within } from '@harness/test-utils';
import { FilterPopover } from '@/components/FilterPopover';
import {
  ACCOUNTS,
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_AVION,
  CATEGORIES,
  USERS,
  USER_RACHEL,
  USER_SAM,
  categoryId,
} from '@harness/fixtures';

/** Only a handful of categories, so the rendered list stays readable. */
const SOME_CATEGORIES = CATEGORIES.filter((c) =>
  ['Grocery', 'Dinner', 'Lunch', 'Travel'].includes(c.name)
);

type Handlers = {
  onToggleCategory: jest.Mock;
  onToggleAccount: jest.Mock;
  onToggleUser: jest.Mock;
  onClearAll: jest.Mock;
};

function renderPopover(
  overrides: Partial<React.ComponentProps<typeof FilterPopover>> = {}
): ReturnType<typeof renderWithUser> & Handlers {
  const handlers: Handlers = {
    onToggleCategory: jest.fn(),
    onToggleAccount: jest.fn(),
    onToggleUser: jest.fn(),
    onClearAll: jest.fn(),
  };

  const result = renderWithUser(
    <FilterPopover
      categories={SOME_CATEGORIES}
      accounts={ACCOUNTS}
      users={USERS}
      selectedCategories={[]}
      selectedAccounts={[]}
      selectedUsers={[]}
      {...handlers}
      {...overrides}
    />
  );

  return { ...result, ...handlers };
}

/** A row is ticked when its checkbox holds the checkmark icon. */
function isTicked(rowName: string): boolean {
  const row = screen.getByRole('button', { name: rowName });
  return within(row).queryByTestId('icon-checkmark') !== null;
}

describe('FilterPopover', () => {
  describe('paid-by filter', () => {
    it('offers one toggle per household member', () => {
      renderPopover();

      expect(screen.getByRole('button', { name: 'Rachel' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sam' })).toBeInTheDocument();
    });

    it('reports the user id when a payer toggle is pressed', async () => {
      const { user, onToggleUser } = renderPopover();

      await user.click(screen.getByRole('button', { name: 'Sam' }));

      expect(onToggleUser).toHaveBeenCalledWith(USER_SAM.id);
      expect(onToggleUser).toHaveBeenCalledTimes(1);
    });

    it('reports the same id again when a selected payer is pressed, so the caller can untoggle', async () => {
      const { user, onToggleUser } = renderPopover({ selectedUsers: [USER_SAM.id] });

      await user.click(screen.getByRole('button', { name: 'Sam' }));

      expect(onToggleUser).toHaveBeenCalledWith(USER_SAM.id);
    });

    it('ticks only the payers that are in the selection', () => {
      renderPopover({ selectedUsers: [USER_RACHEL.id] });

      expect(isTicked('Rachel')).toBe(true);
      expect(isTicked('Sam')).toBe(false);
    });

    it('leaves both payer toggles unticked when nothing is selected', () => {
      renderPopover();

      expect(isTicked('Rachel')).toBe(false);
      expect(isTicked('Sam')).toBe(false);
    });
  });

  describe('account filter', () => {
    it('groups the accounts under each owner', () => {
      renderPopover();

      expect(screen.getByText("Rachel's Accounts")).toBeInTheDocument();
      expect(screen.getByText("Sam's Accounts")).toBeInTheDocument();
      expect(screen.getAllByText('5 cards')).toHaveLength(2);
    });

    it('reports the account id when an account row is pressed', async () => {
      const { user, onToggleAccount } = renderPopover();

      await user.click(screen.getByRole('button', { name: 'Avion Visa Platinum' }));

      expect(onToggleAccount).toHaveBeenCalledWith(ACCOUNT_RACHEL_AVION.id);
      expect(onToggleAccount).toHaveBeenCalledTimes(1);
    });

    it('ticks only the accounts that are in the selection', () => {
      renderPopover({ selectedAccounts: [ACCOUNT_RACHEL_AVION.id] });

      expect(isTicked('Avion Visa Platinum')).toBe(true);
      expect(isTicked('ION+ Visa')).toBe(false);
      expect(isTicked('Avion Visa Infinite')).toBe(false);
    });

    it('counts how many accounts are currently selected', () => {
      renderPopover({
        selectedAccounts: [ACCOUNT_RACHEL_AVION.id, ACCOUNT_RACHEL_ION.id, ACCOUNT_SAM_AVION.id],
      });

      expect(screen.getByText('3 selected')).toBeInTheDocument();
    });

    it('hides the selected count while no account is selected', () => {
      renderPopover();

      expect(screen.queryByText(/selected$/)).not.toBeInTheDocument();
    });

    it("greys out the partner's cards while only one payer is selected", async () => {
      const { user, onToggleAccount } = renderPopover({ selectedUsers: [USER_RACHEL.id] });

      await user.click(screen.getByRole('button', { name: 'Avion Visa Infinite' }));

      expect(onToggleAccount).not.toHaveBeenCalled();
    });

    it("keeps the selected payer's own cards pressable", async () => {
      const { user, onToggleAccount } = renderPopover({ selectedUsers: [USER_RACHEL.id] });

      await user.click(screen.getByRole('button', { name: 'Avion Visa Platinum' }));

      expect(onToggleAccount).toHaveBeenCalledWith(ACCOUNT_RACHEL_AVION.id);
    });

    it('leaves every card pressable once both payers are selected', async () => {
      const { user, onToggleAccount } = renderPopover({
        selectedUsers: [USER_RACHEL.id, USER_SAM.id],
      });

      await user.click(screen.getByRole('button', { name: 'Avion Visa Infinite' }));

      expect(onToggleAccount).toHaveBeenCalledWith(ACCOUNT_SAM_AVION.id);
    });

    it('lists accounts that belong to neither payer in their own section', () => {
      renderPopover({
        accounts: [
          ACCOUNT_RACHEL_AVION,
          { id: 'account-shared-joint', name: 'Joint Chequing', user_id: 'user-nobody' },
        ],
      });

      expect(screen.getByText('Other Accounts')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Joint Chequing' })).toBeInTheDocument();
    });

    it('omits an owner section entirely when that owner has no cards', () => {
      renderPopover({ accounts: ACCOUNTS.filter((a) => a.user_id === USER_SAM.id) });

      expect(screen.queryByText("Rachel's Accounts")).not.toBeInTheDocument();
      expect(screen.getByText("Sam's Accounts")).toBeInTheDocument();
    });
  });

  describe('category filter', () => {
    it('lists every category it was given', () => {
      renderPopover();

      for (const category of SOME_CATEGORIES) {
        expect(screen.getByRole('button', { name: category.name })).toBeInTheDocument();
      }
    });

    it('reports the category id when a category row is pressed', async () => {
      const { user, onToggleCategory } = renderPopover();

      await user.click(screen.getByRole('button', { name: 'Grocery' }));

      expect(onToggleCategory).toHaveBeenCalledWith(categoryId('Grocery'));
      expect(onToggleCategory).toHaveBeenCalledTimes(1);
    });

    it('ticks only the categories that are in the selection', () => {
      renderPopover({ selectedCategories: [categoryId('Dinner'), categoryId('Travel')] });

      expect(isTicked('Dinner')).toBe(true);
      expect(isTicked('Travel')).toBe(true);
      expect(isTicked('Grocery')).toBe(false);
    });
  });

  describe('search box', () => {
    it('narrows the category list to what the search matches', async () => {
      const { user } = renderPopover();

      await user.type(screen.getByPlaceholderText('Filter categories or accounts...'), 'din');

      expect(screen.getByRole('button', { name: 'Dinner' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Grocery' })).not.toBeInTheDocument();
    });

    it('narrows the account list to what the search matches', async () => {
      const { user } = renderPopover();

      await user.type(screen.getByPlaceholderText('Filter categories or accounts...'), 'avion');

      expect(screen.getByRole('button', { name: 'Avion Visa Platinum' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'ION+ Visa' })).not.toBeInTheDocument();
    });

    it('matches regardless of the case that was typed', async () => {
      const { user } = renderPopover();

      await user.type(screen.getByPlaceholderText('Filter categories or accounts...'), 'GROCERY');

      expect(screen.getByRole('button', { name: 'Grocery' })).toBeInTheDocument();
    });

    it('leaves the payer toggles alone, since the search only covers categories and accounts', async () => {
      const { user } = renderPopover();

      await user.type(screen.getByPlaceholderText('Filter categories or accounts...'), 'zzz');

      expect(screen.getByRole('button', { name: 'Rachel' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sam' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Grocery' })).not.toBeInTheDocument();
    });
  });

  describe('clear all', () => {
    it('calls onClearAll when the clear button is pressed', async () => {
      const { user, onClearAll } = renderPopover({
        selectedCategories: [categoryId('Grocery')],
        selectedAccounts: [ACCOUNT_RACHEL_AVION.id],
        selectedUsers: [USER_SAM.id],
      });

      await user.click(screen.getByRole('button', { name: 'Clear all' }));

      expect(onClearAll).toHaveBeenCalledTimes(1);
    });

    it('does not toggle any individual filter on its way through clear all', async () => {
      const { user, onToggleCategory, onToggleAccount, onToggleUser } = renderPopover();

      await user.click(screen.getByRole('button', { name: 'Clear all' }));

      expect(onToggleCategory).not.toHaveBeenCalled();
      expect(onToggleAccount).not.toHaveBeenCalled();
      expect(onToggleUser).not.toHaveBeenCalled();
    });

    it('shows nothing ticked once the caller has cleared the selection', () => {
      renderPopover();

      expect(screen.queryAllByTestId('icon-checkmark')).toHaveLength(0);
    });
  });
});
