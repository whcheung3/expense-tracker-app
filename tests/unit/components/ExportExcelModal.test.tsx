import React from 'react';
import { render, screen, renderWithUser } from '@harness/test-utils';
import { ExportExcelModal } from '@/components/ExportExcelModal';
import { toastState } from '@harness/store-utils';
import {
  CATEGORIES,
  USERS,
  ACCOUNTS,
  AUG_2026_TRANSACTIONS,
} from '@harness/fixtures';
import * as excelExport from '@/lib/excel-export';

const AUGUST = new Date(2026, 7, 1, 12, 0, 0);

describe('ExportExcelModal', () => {
  const defaultProps = {
    visible: true,
    onClose: jest.fn(),
    selectedDate: AUGUST,
    monthTransactions: AUG_2026_TRANSACTIONS,
    categories: CATEGORIES,
    users: USERS,
    accounts: ACCOUNTS,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing when not visible', () => {
    render(<ExportExcelModal {...defaultProps} visible={false} />);
    expect(screen.queryByText('Export to Excel')).not.toBeInTheDocument();
  });

  it('renders the modal header and export options when visible', () => {
    render(<ExportExcelModal {...defaultProps} />);

    expect(screen.getByText('Export to Excel')).toBeInTheDocument();
    expect(screen.getByText('August 2026')).toBeInTheDocument();
    expect(screen.getByText('AUG2026')).toBeInTheDocument();
    expect(screen.getByText('All-Time History')).toBeInTheDocument();
    expect(screen.getByText('Multi-Tab')).toBeInTheDocument();
  });

  it('calls onClose when clicking the close or cancel button', async () => {
    const onClose = jest.fn();
    const { user } = renderWithUser(
      <ExportExcelModal {...defaultProps} onClose={onClose} />
    );

    await user.click(screen.getByTestId('close-export-modal'));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('exports single month and triggers success toast when Current Month is clicked', async () => {
    const exportSpy = jest
      .spyOn(excelExport, 'exportSingleMonthExcel')
      .mockResolvedValueOnce('AUG2026_Expenses.xlsx');

    const onClose = jest.fn();
    const { user } = renderWithUser(
      <ExportExcelModal {...defaultProps} onClose={onClose} />
    );

    await user.click(screen.getByTestId('export-current-month-btn'));

    expect(exportSpy).toHaveBeenCalledWith(
      AUGUST,
      AUG_2026_TRANSACTIONS,
      CATEGORIES,
      USERS,
      ACCOUNTS
    );
    expect(toastState()).toMatchObject({
      visible: true,
      type: 'success',
      message: 'Exported AUG2026_Expenses.xlsx',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('exports all months and triggers success toast when All-Time History is clicked', async () => {
    const exportSpy = jest
      .spyOn(excelExport, 'exportAllMonthsExcel')
      .mockResolvedValueOnce('Household_Expenses_All_Months.xlsx');

    const onClose = jest.fn();
    const { user } = renderWithUser(
      <ExportExcelModal {...defaultProps} onClose={onClose} />
    );

    await user.click(screen.getByTestId('export-all-history-btn'));

    expect(exportSpy).toHaveBeenCalledWith(CATEGORIES, USERS, ACCOUNTS);
    expect(toastState()).toMatchObject({
      visible: true,
      type: 'success',
      message: 'Exported Household_Expenses_All_Months.xlsx',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('handles and displays error toast when export fails', async () => {
    jest
      .spyOn(excelExport, 'exportSingleMonthExcel')
      .mockRejectedValueOnce(new Error('Permission denied'));

    const { user } = renderWithUser(<ExportExcelModal {...defaultProps} />);

    await user.click(screen.getByTestId('export-current-month-btn'));

    expect(toastState()).toMatchObject({
      visible: true,
      type: 'error',
      message: 'Failed to export Excel: Permission denied',
    });
  });
});
