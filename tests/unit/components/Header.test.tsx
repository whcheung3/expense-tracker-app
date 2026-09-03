/**
 * The page header: title/subtitle, the optional privacy eye, and the action
 * slot on the right that every screen either inherits or replaces.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, renderWithUser, screen } from '@harness/test-utils';
import { Header } from '@/components/Header';
import { AppPressable } from '@/components/AppPressable';
import { router } from '@harness/mocks/expo-router';

describe('Header', () => {
  it('shows the title it was given', () => {
    render(<Header title="Good morning, Sam" />);

    expect(screen.getByText('Good morning, Sam')).toBeInTheDocument();
  });

  it('shows the subtitle underneath the title', () => {
    render(<Header title="Transactions" subtitle="August 2026 overview" />);

    expect(screen.getByText('August 2026 overview')).toBeInTheDocument();
  });

  it('omits the subtitle line entirely when none is given', () => {
    render(<Header title="Transactions" />);

    expect(screen.queryByText('August 2026 overview')).not.toBeInTheDocument();
  });

  it('falls back to the default greeting when no title is given', () => {
    render(<Header />);

    expect(screen.getByText('Good evening, Sam')).toBeInTheDocument();
  });

  it('leaves out the privacy toggle when no handler is supplied', () => {
    render(<Header title="Wallet" />);

    expect(screen.queryByTestId('icon-eye-outline')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-eye-off-outline')).not.toBeInTheDocument();
  });

  it('shows the privacy toggle once a handler is supplied', () => {
    render(<Header title="Wallet" onTogglePrivacy={jest.fn()} />);

    expect(screen.getByTestId('icon-eye-outline')).toBeInTheDocument();
  });

  it('calls onTogglePrivacy when the eye is tapped', async () => {
    const onTogglePrivacy = jest.fn();
    const { user } = renderWithUser(<Header title="Wallet" onTogglePrivacy={onTogglePrivacy} />);

    // The eye button has no text label, so it is reached through its icon.
    await user.click(screen.getByTestId('icon-eye-outline').closest('[role="button"]')!);

    expect(onTogglePrivacy).toHaveBeenCalledTimes(1);
  });

  it('shows the open eye while amounts are visible', () => {
    render(<Header title="Wallet" isPrivate={false} onTogglePrivacy={jest.fn()} />);

    expect(screen.getByTestId('icon-eye-outline')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-eye-off-outline')).not.toBeInTheDocument();
  });

  it('switches to the crossed-out eye while amounts are hidden', () => {
    render(<Header title="Wallet" isPrivate onTogglePrivacy={jest.fn()} />);

    expect(screen.getByTestId('icon-eye-off-outline')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-eye-outline')).not.toBeInTheDocument();
  });

  it('offers Add Expense by default', () => {
    render(<Header title="Transactions" />);

    expect(screen.getByRole('button', { name: 'Add Expense' })).toBeInTheDocument();
  });

  it('navigates to the add screen when Add Expense is tapped', async () => {
    const { user } = renderWithUser(<Header title="Transactions" />);

    await user.click(screen.getByRole('button', { name: 'Add Expense' }));

    expect(router.navigate).toHaveBeenCalledWith('/add');
  });

  it('replaces the default Add Expense button with a custom action button', () => {
    render(
      <Header
        title="Tabular"
        actionButton={
          <AppPressable onPress={jest.fn()}>
            <Text>Export CSV</Text>
          </AppPressable>
        }
      />
    );

    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Expense' })).not.toBeInTheDocument();
  });

  it('keeps a custom action button even when actions are switched off', () => {
    render(
      <Header
        title="Tabular"
        showActions={false}
        actionButton={
          <AppPressable onPress={jest.fn()}>
            <Text>Export CSV</Text>
          </AppPressable>
        }
      />
    );

    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
  });

  it('renders no action buttons at all when showActions is false', () => {
    render(<Header title="Transactions" showActions={false} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('still renders the privacy toggle when actions are switched off', () => {
    render(<Header title="Wallet" showActions={false} onTogglePrivacy={jest.fn()} />);

    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByTestId('icon-eye-outline')).toBeInTheDocument();
  });
});
