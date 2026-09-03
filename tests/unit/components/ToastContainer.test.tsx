/**
 * The toast is driven through the `toast` helper rather than by setting store
 * state directly, so these tests exercise the same path every screen uses.
 */
import React from 'react';
import { act, advanceTimers, freezeTime, render, renderWithUser, screen } from '@harness/test-utils';
import { ToastContainer } from '@/components/ToastContainer';
import { toast } from '@/lib/toast-store';
import { toastState } from '@harness/store-utils';

/** Shows a toast inside act(), since the store update re-renders the container. */
function showToast(kind: 'success' | 'error' | 'info', message: string): void {
  act(() => {
    toast[kind](message);
  });
}

describe('ToastContainer', () => {
  it('renders nothing while no toast is showing', () => {
    const { container } = render(<ToastContainer />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing once a toast has been dismissed', () => {
    const { container } = render(<ToastContainer />);
    showToast('success', 'Expense saved');

    act(() => {
      toastState().hideToast();
    });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Expense saved')).not.toBeInTheDocument();
  });

  it('shows the message it was given', () => {
    render(<ToastContainer />);

    showToast('success', 'Expense saved');

    expect(screen.getByText('Expense saved')).toBeInTheDocument();
  });

  it('marks a success toast with the checkmark icon', () => {
    render(<ToastContainer />);

    showToast('success', 'Expense saved');

    expect(screen.getByTestId('icon-checkmark-circle')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-alert-circle')).not.toBeInTheDocument();
  });

  it('marks an error toast with the alert icon', () => {
    render(<ToastContainer />);

    showToast('error', 'Could not save expense');

    expect(screen.getByTestId('icon-alert-circle')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-checkmark-circle')).not.toBeInTheDocument();
  });

  it('marks an info toast with the information icon', () => {
    render(<ToastContainer />);

    showToast('info', 'Opening rewards');

    expect(screen.getByTestId('icon-information-circle')).toBeInTheDocument();
  });

  it('colours the three toast kinds differently', () => {
    render(<ToastContainer />);

    showToast('success', 'Saved');
    const successColour = screen.getByTestId('icon-checkmark-circle').getAttribute('data-icon-color');

    showToast('error', 'Failed');
    const errorColour = screen.getByTestId('icon-alert-circle').getAttribute('data-icon-color');

    showToast('info', 'Heads up');
    const infoColour = screen.getByTestId('icon-information-circle').getAttribute('data-icon-color');

    expect(new Set([successColour, errorColour, infoColour]).size).toBe(3);
  });

  it('replaces the previous message when a second toast is raised', () => {
    render(<ToastContainer />);

    showToast('success', 'Expense saved');
    showToast('error', 'Delete failed');

    expect(screen.queryByText('Expense saved')).not.toBeInTheDocument();
    expect(screen.getByText('Delete failed')).toBeInTheDocument();
  });

  it('hides the toast when the user taps it', async () => {
    const { user, container } = renderWithUser(<ToastContainer />);
    showToast('success', 'Expense saved');

    await user.click(screen.getByRole('button', { name: /Expense saved/ }));

    expect(container).toBeEmptyDOMElement();
  });

  it('dismisses itself after 3.5 seconds without any interaction', async () => {
    // The auto-dismiss is a real setTimeout in the store, so the clock has to be
    // under the test's control rather than waited on.
    freezeTime();
    const { container } = render(<ToastContainer />);
    showToast('success', 'Expense saved');

    await advanceTimers(3400);
    expect(screen.getByText('Expense saved')).toBeInTheDocument();

    await advanceTimers(200);
    expect(container).toBeEmptyDOMElement();
  });
});
