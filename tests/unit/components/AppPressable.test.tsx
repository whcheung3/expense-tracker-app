/**
 * AppPressable is the button every control in the app is built from, so these
 * cover the contract the rest of the suite leans on: it clicks, it obeys
 * `disabled`, it forwards testID, and it exposes role="button".
 */
import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, renderWithUser, screen } from '@harness/test-utils';
import { AppPressable } from '@/components/AppPressable';

describe('AppPressable', () => {
  it('calls onPress when the control is clicked', async () => {
    const onPress = jest.fn();
    const { user } = renderWithUser(
      <AppPressable testID="save" onPress={onPress}>
        <Text>Save</Text>
      </AppPressable>
    );

    await user.click(screen.getByTestId('save'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders its children as the button label', () => {
    render(
      <AppPressable onPress={jest.fn()}>
        <Text>Add Expense</Text>
      </AppPressable>
    );

    expect(screen.getByRole('button', { name: 'Add Expense' })).toBeInTheDocument();
  });

  it('does not call onPress while disabled', async () => {
    const onPress = jest.fn();
    const { user } = renderWithUser(
      <AppPressable testID="save" disabled onPress={onPress}>
        <Text>Save</Text>
      </AppPressable>
    );

    await user.click(screen.getByTestId('save'));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('takes a disabled control out of the tab order and dims it', () => {
    render(
      <AppPressable testID="save" disabled onPress={jest.fn()}>
        <Text>Save</Text>
      </AppPressable>
    );

    const button = screen.getByTestId('save');
    expect(button).toHaveAttribute('tabindex', '-1');
    expect(button).toHaveStyle({ opacity: 0.5 });
  });

  it('keeps a disabled control from reporting a press even on mouse down', () => {
    const onPressIn = jest.fn();
    render(
      <AppPressable testID="save" disabled onPress={jest.fn()} onPressIn={onPressIn}>
        <Text>Save</Text>
      </AppPressable>
    );

    fireEvent.mouseDown(screen.getByTestId('save'));

    expect(onPressIn).not.toHaveBeenCalled();
  });

  it('forwards testID to the DOM as data-testid', () => {
    render(
      <AppPressable testID="row-txn-aug-lunch-sam" onPress={jest.fn()}>
        <Text>Ramen Lunch</Text>
      </AppPressable>
    );

    expect(screen.getByTestId('row-txn-aug-lunch-sam')).toBeInTheDocument();
  });

  it('forwards arbitrary accessibility props through to the rendered element', () => {
    render(
      <AppPressable testID="close" aria-label="Dismiss toast" onPress={jest.fn()}>
        <Text>x</Text>
      </AppPressable>
    );

    expect(screen.getByRole('button', { name: 'Dismiss toast' })).toBe(screen.getByTestId('close'));
  });

  it('renders as a button so screen readers and getByRole can find it', () => {
    render(
      <AppPressable testID="save" onPress={jest.fn()}>
        <Text>Save</Text>
      </AppPressable>
    );

    expect(screen.getByTestId('save')).toHaveAttribute('role', 'button');
  });

  it('scales the control down between mouse down and mouse up', () => {
    render(
      <AppPressable testID="save" onPress={jest.fn()}>
        <Text>Save</Text>
      </AppPressable>
    );
    const button = screen.getByTestId('save');

    expect(button).not.toHaveStyle({ opacity: 0.92 });

    fireEvent.mouseDown(button);
    expect(button).toHaveStyle({ transform: 'scale(0.975)', opacity: 0.92 });

    fireEvent.mouseUp(button);
    expect(button).not.toHaveStyle({ opacity: 0.92 });
  });

  it('applies the flat pressed style instead of the scale on large surfaces', () => {
    render(
      <AppPressable testID="card" scaleOnPress={false} onPress={jest.fn()}>
        <Text>Card</Text>
      </AppPressable>
    );
    const card = screen.getByTestId('card');

    fireEvent.mouseDown(card);

    expect(card).toHaveStyle({ opacity: 0.9 });
    expect(card.getAttribute('style')).not.toContain('scale');
  });

  it('releases the pressed style when the pointer leaves without a mouse up', () => {
    render(
      <AppPressable testID="save" onPress={jest.fn()}>
        <Text>Save</Text>
      </AppPressable>
    );
    const button = screen.getByTestId('save');

    fireEvent.mouseDown(button);
    fireEvent.mouseLeave(button);

    expect(button).not.toHaveStyle({ opacity: 0.92 });
  });

  it('reports press in and press out around a click', async () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const { user } = renderWithUser(
      <AppPressable testID="save" onPress={jest.fn()} onPressIn={onPressIn} onPressOut={onPressOut}>
        <Text>Save</Text>
      </AppPressable>
    );

    await user.click(screen.getByTestId('save'));

    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
