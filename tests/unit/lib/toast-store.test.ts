/**
 * The toast store. Everything here turns on a single module-level timer, so
 * every test runs under fake timers — the 3.5s auto-dismiss is the behaviour,
 * and the interesting cases are the ones where a pending timer from an earlier
 * toast must not be allowed to fire against a newer one.
 */
import { toast, useToastStore } from '@/lib/toast-store';
import { toastState } from '@harness/store-utils';
import { freezeTime } from '@harness/test-utils';

const AUTO_HIDE_MS = 3500;

beforeEach(() => {
  freezeTime();
});

describe('showToast', () => {
  it('puts the message on screen with the type it was given', () => {
    useToastStore.getState().showToast('Transaction saved', 'success');

    expect(toastState()).toMatchObject({
      message: 'Transaction saved',
      type: 'success',
      visible: true,
    });
  });

  it('falls back to the info type when none is given', () => {
    useToastStore.getState().showToast('Syncing');

    expect(toastState().type).toBe('info');
  });

  it('stays visible right up to the auto-hide deadline', () => {
    useToastStore.getState().showToast('Transaction saved', 'success');

    jest.advanceTimersByTime(AUTO_HIDE_MS - 1);

    expect(toastState().visible).toBe(true);
  });

  it('hides itself once 3.5 seconds have passed', () => {
    useToastStore.getState().showToast('Transaction saved', 'success');

    jest.advanceTimersByTime(AUTO_HIDE_MS);

    expect(toastState().visible).toBe(false);
    // Only visibility is cleared — the message stays put so the exit animation
    // still has something to render.
    expect(toastState().message).toBe('Transaction saved');
  });

  it('does not let the timer from the previous toast cut the new one short', () => {
    useToastStore.getState().showToast('First message');
    jest.advanceTimersByTime(3000);

    useToastStore.getState().showToast('Second message', 'error');
    // 3.5s after the *first* toast, which would have hidden it without the reset.
    jest.advanceTimersByTime(1000);

    expect(toastState()).toMatchObject({
      message: 'Second message',
      type: 'error',
      visible: true,
    });
  });

  it('gives the replacement toast its own full 3.5 seconds', () => {
    useToastStore.getState().showToast('First message');
    jest.advanceTimersByTime(3000);
    useToastStore.getState().showToast('Second message', 'error');

    jest.advanceTimersByTime(AUTO_HIDE_MS);

    expect(toastState().visible).toBe(false);
  });
});

describe('hideToast', () => {
  it('takes the toast down straight away', () => {
    useToastStore.getState().showToast('Transaction saved', 'success');

    useToastStore.getState().hideToast();

    expect(toastState().visible).toBe(false);
  });

  it('cancels the pending timer so a later toast is not hidden by it', () => {
    useToastStore.getState().showToast('First message');
    jest.advanceTimersByTime(3000);

    useToastStore.getState().hideToast();
    useToastStore.getState().showToast('Second message');
    // Crosses the first toast's original 3.5s deadline.
    jest.advanceTimersByTime(600);

    expect(toastState()).toMatchObject({ message: 'Second message', visible: true });
  });
});

describe('the toast shorthands', () => {
  it('tags a success toast', () => {
    toast.success('Saved');

    expect(toastState()).toMatchObject({ message: 'Saved', type: 'success', visible: true });
  });

  it('tags an error toast', () => {
    toast.error('Could not save');

    expect(toastState()).toMatchObject({ message: 'Could not save', type: 'error', visible: true });
  });

  it('tags an info toast', () => {
    toast.info('Syncing');

    expect(toastState()).toMatchObject({ message: 'Syncing', type: 'info', visible: true });
  });
});
