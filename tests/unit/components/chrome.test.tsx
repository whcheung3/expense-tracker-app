/**
 * The app chrome: the desktop sidebar, the household avatar badge, the brand
 * logo, and the dashboard promo carousel. None of them own data — they are the
 * furniture around the screens — so the assertions here are about navigation,
 * which item reads as active, and what the user can see.
 */
import React from 'react';
import { render, renderWithUser, screen, within } from '@harness/test-utils';
import Sidebar from '@/components/Sidebar';
import { UserAvatar } from '@/components/UserAvatar';
import { TabulateLogo } from '@/components/TabulateLogo';
import { mockPathname, router } from '@harness/mocks/expo-router';
import { toastState } from '@harness/store-utils';
import { HOUSEHOLD_AVATAR } from '@/lib/constants';

/** Ionicons render as `icon-<name>`, so the active variant is visible in the DOM. */
function iconNameInsideNavItem(label: string): string | null {
  const row = screen.getByRole('button', { name: label });
  const icon = row.querySelector('[data-icon-name]');
  return icon?.getAttribute('data-icon-name') ?? null;
}

describe('Sidebar', () => {
  it('lists every destination in the app', () => {
    render(<Sidebar />);

    for (const label of ['Home', 'Transactions', 'Tabular', 'Add Expense', 'Wallet']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('shows the product name next to the logo', () => {
    render(<Sidebar />);

    expect(screen.getByText('TABULATE')).toBeInTheDocument();
    expect(screen.getByText('Household Expenses')).toBeInTheDocument();
  });

  it('navigates to the route behind a nav item when it is pressed', async () => {
    const { user } = renderWithUser(<Sidebar />);

    await user.click(screen.getByRole('button', { name: 'Transactions' }));

    expect(router.navigate).toHaveBeenCalledWith('/transactions');
  });

  it('navigates to the add screen from the sidebar without carrying an editId', async () => {
    const { user } = renderWithUser(<Sidebar />);

    await user.click(screen.getByRole('button', { name: 'Add Expense' }));

    // navigate() replaces the target route's params, so no editId can linger.
    expect(router.navigate).toHaveBeenCalledWith('/add');
  });

  it('goes home when the brand logo is pressed', async () => {
    const { user } = renderWithUser(<Sidebar />);

    await user.click(screen.getByRole('button', { name: /TABULATE/ }));

    expect(router.navigate).toHaveBeenCalledWith('/');
  });

  it('marks Home as the active item on the root route', () => {
    mockPathname('/');
    render(<Sidebar />);

    expect(iconNameInsideNavItem('Home')).toBe('home');
    expect(iconNameInsideNavItem('Transactions')).toBe('receipt-outline');
  });

  it('moves the active marker to the item matching the current route', () => {
    mockPathname('/wallet');
    render(<Sidebar />);

    expect(iconNameInsideNavItem('Wallet')).toBe('card');
    expect(iconNameInsideNavItem('Home')).toBe('home-outline');
  });

  it('still treats Home as active on the index route alias', () => {
    // expo-router reports the dashboard as '/index' in some navigation states.
    mockPathname('/index');
    render(<Sidebar />);

    expect(iconNameInsideNavItem('Home')).toBe('home');
  });

  it('marks nothing as active on a route the sidebar does not list', () => {
    mockPathname('/settings');
    render(<Sidebar />);

    expect(iconNameInsideNavItem('Home')).toBe('home-outline');
    expect(iconNameInsideNavItem('Wallet')).toBe('card-outline');
  });

  it('hides the nav labels once the rail is collapsed', async () => {
    const { user } = renderWithUser(<Sidebar />);

    await user.click(screen.getByTestId('icon-chevron-back').closest('[role="button"]')!);

    expect(screen.queryByText('Transactions')).not.toBeInTheDocument();
    expect(screen.queryByText('TABULATE')).not.toBeInTheDocument();
    expect(screen.getByTestId('icon-chevron-forward')).toBeInTheDocument();
  });

  it('keeps the destinations reachable while collapsed', async () => {
    const { user } = renderWithUser(<Sidebar />);
    await user.click(screen.getByTestId('icon-chevron-back').closest('[role="button"]')!);

    await user.click(screen.getByTestId('icon-receipt-outline').closest('[role="button"]')!);

    expect(router.navigate).toHaveBeenCalledWith('/transactions');
  });

  it('brings the labels back when the rail is expanded again', async () => {
    const { user } = renderWithUser(<Sidebar />);
    await user.click(screen.getByTestId('icon-chevron-back').closest('[role="button"]')!);

    await user.click(screen.getByTestId('icon-chevron-forward').closest('[role="button"]')!);

    expect(screen.getByRole('button', { name: 'Transactions' })).toBeInTheDocument();
    expect(screen.getByText('TABULATE')).toBeInTheDocument();
  });
});

describe('UserAvatar', () => {
  it('shows the first letter of the name', () => {
    render(<UserAvatar name="Rachel" variant="partner" />);

    expect(screen.getByText('R')).toBeInTheDocument();
  });

  it('upper-cases an initial that was stored in lower case', () => {
    render(<UserAvatar name="sam" variant="me" />);

    expect(screen.getByText('S')).toBeInTheDocument();
  });

  it('paints the primary user in the "me" colour', () => {
    const { container } = render(<UserAvatar name="Sam" variant="me" />);

    expect(container.firstChild).toHaveStyle({ backgroundColor: HOUSEHOLD_AVATAR.me.bg });
    expect(screen.getByText('S')).toHaveStyle({ color: HOUSEHOLD_AVATAR.me.text });
  });

  it('paints the partner in a different colour, so the two never blur together', () => {
    const { container } = render(<UserAvatar name="Rachel" variant="partner" />);

    expect(container.firstChild).toHaveStyle({ backgroundColor: HOUSEHOLD_AVATAR.partner.bg });
    expect(HOUSEHOLD_AVATAR.partner.bg).not.toBe(HOUSEHOLD_AVATAR.me.bg);
  });

  it('scales the badge and its initial to the requested size', () => {
    const { container } = render(<UserAvatar name="Sam" variant="me" size={40} />);

    expect(container.firstChild).toHaveStyle({ width: '40px', height: '40px' });
    // 40 * 0.46 rounded — the initial grows with the badge rather than staying fixed.
    expect(screen.getByText('S')).toHaveStyle({ fontSize: '18px' });
  });
});

describe('TabulateLogo', () => {
  it('renders the brand mark', () => {
    const { container } = render(<TabulateLogo />);

    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('sizes the badge to 36px by default', () => {
    const { container } = render(<TabulateLogo />);

    expect(container.firstChild).toHaveStyle({ width: '36px', height: '36px' });
  });

  it('scales the artwork with the requested badge size', () => {
    const { container } = render(<TabulateLogo size={50} />);

    expect(container.firstChild).toHaveStyle({ width: '50px', height: '50px' });
  });
});

