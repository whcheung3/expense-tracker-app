/**
 * The delete confirmation dialog. It renders through React Native's Modal, so
 * its content lands in a portal on document.body rather than inside the
 * render container — every query here goes through `screen`.
 */
import React from 'react';
import { render, renderWithUser, screen } from '@harness/test-utils';

import { DeleteConfirmationModal } from '@/components/DeleteConfirmationModal';

describe('DeleteConfirmationModal', () => {
  it('renders nothing at all while it is not visible', () => {
    render(
      <DeleteConfirmationModal
        visible={false}
        itemTitle="Sushi Dinner"
        amount={60}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.queryByText('Delete Expense?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows the default title when none is given', () => {
    render(<DeleteConfirmationModal visible onClose={jest.fn()} onConfirm={jest.fn()} />);

    expect(screen.getByText('Delete Expense?')).toBeInTheDocument();
  });

  it('shows a caller-supplied title instead of the default', () => {
    render(
      <DeleteConfirmationModal
        visible
        title="Remove this card?"
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText('Remove this card?')).toBeInTheDocument();
    expect(screen.queryByText('Delete Expense?')).not.toBeInTheDocument();
  });

  it('names the item that is about to be deleted', () => {
    render(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        amount={60}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText('Sushi Dinner')).toBeInTheDocument();
  });

  it('shows the amount as Canadian currency with two decimals', () => {
    render(
      <DeleteConfirmationModal
        visible
        itemTitle="Costco Run"
        amount={1234.5}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText('$1,234.50 CAD')).toBeInTheDocument();
  });

  it('shows a zero amount rather than treating it as missing', () => {
    render(
      <DeleteConfirmationModal
        visible
        itemTitle="Free Sample"
        amount={0}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText('$0.00 CAD')).toBeInTheDocument();
  });

  it('leaves the amount out when only an item title is given', () => {
    render(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText('Sushi Dinner')).toBeInTheDocument();
    expect(screen.queryByText(/CAD$/)).not.toBeInTheDocument();
  });

  it('skips the item summary card when there is no item title', () => {
    render(
      <DeleteConfirmationModal visible amount={60} onClose={jest.fn()} onConfirm={jest.fn()} />
    );

    expect(screen.queryByText('$60.00 CAD')).not.toBeInTheDocument();
    expect(
      screen.getByText('Are you sure you want to delete this record? This action cannot be undone.')
    ).toBeInTheDocument();
  });

  it('calls onConfirm when Delete is pressed', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const { user } = renderWithUser(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        amount={60}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onClose when Cancel is pressed', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const { user } = renderWithUser(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        amount={60}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('calls onClose when the backdrop behind the dialog is pressed', async () => {
    const onClose = jest.fn();
    const { user } = renderWithUser(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        onClose={onClose}
        onConfirm={jest.fn()}
      />
    );

    await user.click(screen.getByTestId('delete-confirmation-backdrop'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reads "Deleting..." on the confirm button while the delete is in flight', () => {
    render(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        isDeleting
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('ignores a second confirm while the delete is already in flight', async () => {
    const onConfirm = jest.fn();
    const { user } = renderWithUser(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        isDeleting
        onClose={jest.fn()}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Deleting...' }));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blocks Cancel while the delete is in flight', async () => {
    const onClose = jest.fn();
    const { user } = renderWithUser(
      <DeleteConfirmationModal
        visible
        itemTitle="Sushi Dinner"
        isDeleting
        onClose={onClose}
        onConfirm={jest.fn()}
      />
    );

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('tabindex', '-1');
    await user.click(cancel);

    expect(onClose).not.toHaveBeenCalled();
  });
});
