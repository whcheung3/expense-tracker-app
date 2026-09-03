import * as XLSX from 'xlsx';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///mock-cache/',
  writeAsStringAsync: jest.fn().mockResolvedValue(undefined),
  EncodingType: { Base64: 'base64' },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

import {
  getMonthSheetName,
  buildMonthWorksheet,
  generateSingleMonthWorkbook,
  generateAllMonthsWorkbook,
  exportSingleMonthExcel,
  exportAllMonthsExcel,
  saveAndShareWorkbook,
} from '@/lib/excel-export';
import {
  ACCOUNT_RACHEL_ION,
  ACCOUNT_SAM_PASSPORT,
  CATEGORIES,
  categoryId,
  USER_RACHEL,
  USER_SAM,
  makeTransaction,
} from '@harness/fixtures';
import { Category, Account, User } from '@/lib/types';

describe('excel-export', () => {
  const mockUsers: User[] = [USER_RACHEL, USER_SAM];
  const mockCategories: Category[] = CATEGORIES;
  const mockAccounts: Account[] = [ACCOUNT_RACHEL_ION, ACCOUNT_SAM_PASSPORT];

  it('formats month sheet name with uppercase 3-letter month and 4-digit year', () => {
    expect(getMonthSheetName(new Date(2026, 7, 15))).toBe('AUG2026');
    expect(getMonthSheetName(new Date(2024, 0, 1))).toBe('JAN2024');
    expect(getMonthSheetName(new Date(2025, 11, 31))).toBe('DEC2025');
  });

  it('builds a worksheet with 9 columns matching the requested layout and split formulas', () => {
    const txnRachel5050 = makeTransaction({
      id: 'txn-rachel-1',
      date: '2026-08-10',
      item: 'Costco Wholesale',
      category_id: categoryId('Grocery'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_ION.id,
      total_amount: 150.0,
      owed_amount: null, // 50/50 split -> =E2/2
    });

    const txnSamAllOwed = makeTransaction({
      id: 'txn-sam-1',
      date: '2026-08-12',
      item: 'Rachel Medicine',
      category_id: categoryId('Dinner'),
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_PASSPORT.id,
      total_amount: 60.0,
      owed_amount: 60.0, // 100% all owed -> =H3
    });

    const txnRachelNoneOwed = makeTransaction({
      id: 'txn-rachel-2',
      date: '2026-08-14',
      item: 'Rachel Personal Gift',
      category_id: categoryId('Clothes'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_ION.id,
      total_amount: 80.0,
      owed_amount: 0, // None owed -> 0
    });

    const txnSamCustom = makeTransaction({
      id: 'txn-sam-2',
      date: '2026-08-16',
      item: 'Shared Utilities',
      category_id: categoryId('Hydro & Water'),
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_PASSPORT.id,
      total_amount: 100.0,
      owed_amount: 30.0, // Custom owed -> 30
    });

    const ws = buildMonthWorksheet(
      'AUG2026',
      [txnRachel5050, txnSamAllOwed, txnRachelNoneOwed, txnSamCustom],
      mockCategories,
      mockUsers,
      mockAccounts
    );

    // Header row (Row 1)
    expect(ws['A1']?.v).toBe('Date');
    expect(ws['B1']?.v).toBe('Category');
    expect(ws['C1']?.v).toBe('Item');
    expect(ws['D1']?.v).toBe('Rachel Method');
    expect(ws['E1']?.v).toBe('Rachel Total');
    expect(ws['F1']?.v).toBe('Rachel Owed');
    expect(ws['G1']?.v).toBe('Sam Method');
    expect(ws['H1']?.v).toBe('Sam Total');
    expect(ws['I1']?.v).toBe('Sam Owed');

    // Data Row 1 (Row 2: Rachel 50/50)
    expect(ws['A2']?.v).toBe('2026-08-10');
    expect(ws['B2']?.v).toBe('Grocery');
    expect(ws['C2']?.v).toBe('Costco Wholesale');
    expect(ws['D2']?.v).toBe(ACCOUNT_RACHEL_ION.name);
    expect(ws['E2']?.v).toBe(150);
    expect(ws['F2']?.f).toBe('E2/2'); // 50/50 formula

    // Data Row 2 (Row 3: Sam All Owed)
    expect(ws['A3']?.v).toBe('2026-08-12');
    expect(ws['C3']?.v).toBe('Rachel Medicine');
    expect(ws['G3']?.v).toBe(ACCOUNT_SAM_PASSPORT.name);
    expect(ws['H3']?.v).toBe(60);
    expect(ws['I3']?.f).toBe('H3'); // All owed formula

    // Data Row 3 (Row 4: Rachel None Owed)
    expect(ws['A4']?.v).toBe('2026-08-14');
    expect(ws['E4']?.v).toBe(80);
    expect(ws['F4']?.v).toBe(0); // None owed -> 0

    // Data Row 4 (Row 5: Sam Custom Owed 30)
    expect(ws['A5']?.v).toBe('2026-08-16');
    expect(ws['H5']?.v).toBe(100);
    expect(ws['I5']?.v).toBe(30); // Custom owed number

    // Summary Total Row (Row 7: after blank row 6)
    expect(ws['C7']?.v).toBe('TOTAL');
    expect(ws['E7']?.f).toBe('SUM(E2:E5)');
    expect(ws['F7']?.f).toBe('SUM(F2:F5)');
    expect(ws['H7']?.f).toBe('SUM(H2:H5)');
    expect(ws['I7']?.f).toBe('SUM(I2:I5)');

    // Settlement Row (Row 8)
    expect(ws['C8']?.v).toBe('SETTLEMENT');
    expect(ws['F8']?.f).toBe('F7-I7');
  });

  it('generates a single-month workbook with active month sheet tab', () => {
    const txn = makeTransaction({
      id: 'txn-1',
      date: '2026-08-01',
      item: 'Groceries',
      category_id: categoryId('Grocery'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_ION.id,
      total_amount: 100,
      owed_amount: 50,
    });

    const wb = generateSingleMonthWorkbook(
      new Date(2026, 7, 1),
      [txn],
      mockCategories,
      mockUsers,
      mockAccounts
    );

    expect(wb.SheetNames).toEqual(['AUG2026']);
    expect(wb.Sheets['AUG2026']).toBeDefined();
  });

  it('generates a multi-tab workbook grouping records by month across years', () => {
    const txnAug26 = makeTransaction({
      id: 'txn-aug-26',
      date: '2026-08-15',
      item: 'August Dinner',
      category_id: categoryId('Dinner'),
      paid_by: USER_SAM.id,
      account_id: ACCOUNT_SAM_PASSPORT.id,
      total_amount: 80,
      owed_amount: 40,
    });

    const txnSep26 = makeTransaction({
      id: 'txn-sep-26',
      date: '2026-09-02',
      item: 'September Supplies',
      category_id: categoryId('Grocery'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_ION.id,
      total_amount: 120,
      owed_amount: 60,
    });

    const txnJan25 = makeTransaction({
      id: 'txn-jan-25',
      date: '2025-01-10',
      item: 'Winter Heating',
      category_id: categoryId('Grocery'),
      paid_by: USER_RACHEL.id,
      account_id: ACCOUNT_RACHEL_ION.id,
      total_amount: 200,
      owed_amount: 100,
    });

    const wb = generateAllMonthsWorkbook(
      [txnAug26, txnSep26, txnJan25],
      mockCategories,
      mockUsers,
      mockAccounts
    );

    // Sorted chronologically
    expect(wb.SheetNames).toEqual(['JAN2025', 'AUG2026', 'SEP2026']);
    expect(wb.Sheets['JAN2025']).toBeDefined();
    expect(wb.Sheets['AUG2026']).toBeDefined();
    expect(wb.Sheets['SEP2026']).toBeDefined();
  });

  describe('saveAndShareWorkbook & export functions', () => {
    it('generates filename and completes exportSingleMonthExcel', async () => {
      const writeFileSpy = jest.spyOn(XLSX, 'writeFile').mockImplementation(() => {});
      const txn = makeTransaction({ id: 'txn-1', date: '2026-08-01' });

      const filename = await exportSingleMonthExcel(
        new Date(2026, 7, 1),
        [txn],
        mockCategories,
        mockUsers,
        mockAccounts
      );

      expect(filename).toBe('Expenses_AUG2026.xlsx');
    });

    it('generates filename and completes exportAllMonthsExcel', async () => {
      const writeFileSpy = jest.spyOn(XLSX, 'writeFile').mockImplementation(() => {});

      const filename = await exportAllMonthsExcel(
        mockCategories,
        mockUsers,
        mockAccounts
      );

      expect(filename).toMatch(/^Expenses_All_History_\d{8}\.xlsx$/);
    });
  });
});
