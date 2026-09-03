import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { render } from '@harness/test-utils';
import { MasterPasswordGate } from '@/components/MasterPasswordGate';
import { useAuthLockStore, getMasterPassword } from '@/lib/auth-lock-store';

describe('MasterPasswordGate', () => {
  beforeEach(() => {
    useAuthLockStore.setState({
      isUnlocked: false,
      isLoading: false,
      error: null,
      failedAttempts: 0,
      cooldownUntil: null,
      cooldownRemaining: 0,
    });
  });

  it('renders the lock gate with brand header, input field, and unlock button', () => {
    render(<MasterPasswordGate />);

    expect(screen.getByText('TABULATE')).toBeInTheDocument();
    expect(screen.getByText('Household Master Passcode')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter password...')).toBeInTheDocument();
    expect(screen.getByText('Remember this device for 30 days')).toBeInTheDocument();
    expect(screen.getByText('Unlock Vault')).toBeInTheDocument();
  });

  it('toggles password visibility when eye icon is clicked', () => {
    render(<MasterPasswordGate />);

    const input = screen.getByPlaceholderText('Enter password...');
    // Initial: password type
    expect(input).toHaveAttribute('type', 'password');

    // Click toggle button
    const eyeBtn = screen.getByRole('button', { name: 'Toggle password visibility' });
    fireEvent.click(eyeBtn);

    // After click: secureTextEntry is disabled
    expect(input).not.toHaveAttribute('type', 'password');
  });

  it('shows error message when unlock fails', async () => {
    render(<MasterPasswordGate />);

    const input = screen.getByPlaceholderText('Enter password...');
    fireEvent.change(input, { target: { value: 'wrong_secret' } });

    const unlockBtn = screen.getByText('Unlock Vault');
    fireEvent.click(unlockBtn);

    await waitFor(() => {
      expect(screen.getByText(/Incorrect password/)).toBeInTheDocument();
    });
    expect(useAuthLockStore.getState().isUnlocked).toBe(false);
  });

  it('unlocks the app when correct password is entered', async () => {
    render(<MasterPasswordGate />);

    const input = screen.getByPlaceholderText('Enter password...');
    const correctPassword = getMasterPassword();
    fireEvent.change(input, { target: { value: correctPassword } });

    const unlockBtn = screen.getByText('Unlock Vault');
    fireEvent.click(unlockBtn);

    await waitFor(() => {
      expect(useAuthLockStore.getState().isUnlocked).toBe(true);
    });
  });
});
