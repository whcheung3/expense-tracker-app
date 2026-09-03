import * as XLSX from 'xlsx';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { format } from 'date-fns';
import { parseLocalDate, formatMonthKey } from './date-utils';
import { Account, Category, Transaction, User } from './types';
import { resolveHousehold } from './household';
import { api } from './api';

export interface ExportData {
  transactions: Transaction[];
  categories: Category[];
  users: User[];
  accounts: Account[];
}

/**
 * Format month key as legacy uppercase sheet name, e.g. "AUG2026", "JAN2024"
 */
export function getMonthSheetName(date: Date): string {
  return format(date, 'MMM').toUpperCase() + format(date, 'yyyy');
}

/**
 * Builds a single month Worksheet following the exact 12-column legacy format.
 */
export function buildMonthWorksheet(
  monthLabel: string,
  transactions: Transaction[],
  categories: Category[],
  users: User[],
  accounts: Account[]
): XLSX.WorkSheet {
  const catMap = new Map<string, string>();
  categories.forEach((c) => catMap.set(c.id, c.name));

  const accMap = new Map<string, string>();
  accounts.forEach((a) => accMap.set(a.id, a.name));

  const userMap = new Map<string, string>();
  users.forEach((u) => userMap.set(u.id, u.name));

  // Determine household users (defaulting Rachel as User 1, Sam as User 2)
  const household = resolveHousehold(users);
  const rachelUser = users.find((u) => u.name.toLowerCase().includes('rachel')) || users[0];
  const samUser = users.find((u) => u.id !== rachelUser?.id) || users[1] || users[0];

  const rachelName = rachelUser?.name || 'Rachel';
  const samName = samUser?.name || 'Sam';

  // Sort transactions chronologically (oldest to newest within month)
  const sortedTxns = [...transactions].sort((a, b) => {
    const dDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (dDiff !== 0) return dDiff;
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  // Header row matching requested 9-column layout (removed #, Notes, Spacer)
  const headers = [
    'Date',
    'Category',
    'Item',
    `${rachelName} Method`,
    `${rachelName} Total`,
    `${rachelName} Owed`,
    `${samName} Method`,
    `${samName} Total`,
    `${samName} Owed`,
  ];

  const rows: (string | number | null | undefined | { f: string })[][] = [headers];

  sortedTxns.forEach((txn, idx) => {
    const isRachel = txn.paid_by === rachelUser?.id;
    const catName = catMap.get(txn.category_id) || 'Other';
    const accName = txn.account_id ? accMap.get(txn.account_id) || '' : '';
    const total = Number(txn.total_amount || 0);
    const r = idx + 2; // Excel 1-based row index (Row 1 is header)

    let rachelOwedCell: any = '';
    let samOwedCell: any = '';

    if (isRachel) {
      if (txn.owed_amount === null || txn.owed_amount === undefined || (total !== 0 && Math.abs(Number(txn.owed_amount) - total / 2) < 0.001)) {
        // 50/50 split -> formula =cell/2
        rachelOwedCell = { f: `E${r}/2` };
      } else if (total !== 0 && Math.abs(Number(txn.owed_amount) - total) < 0.001) {
        // 100% all owed -> formula =cell
        rachelOwedCell = { f: `E${r}` };
      } else if (Number(txn.owed_amount) === 0) {
        // None owed -> 0
        rachelOwedCell = 0;
      } else {
        // Custom amount
        rachelOwedCell = Number(txn.owed_amount);
      }
    } else {
      if (txn.owed_amount === null || txn.owed_amount === undefined || (total !== 0 && Math.abs(Number(txn.owed_amount) - total / 2) < 0.001)) {
        // 50/50 split -> formula =cell/2
        samOwedCell = { f: `H${r}/2` };
      } else if (total !== 0 && Math.abs(Number(txn.owed_amount) - total) < 0.001) {
        // 100% all owed -> formula =cell
        samOwedCell = { f: `H${r}` };
      } else if (Number(txn.owed_amount) === 0) {
        // None owed -> 0
        samOwedCell = 0;
      } else {
        // Custom amount
        samOwedCell = Number(txn.owed_amount);
      }
    }

    const row = [
      txn.date,
      catName,
      txn.item || '',
      isRachel ? accName : '',
      isRachel ? total : '',
      isRachel ? rachelOwedCell : '',
      !isRachel ? accName : '',
      !isRachel ? total : '',
      !isRachel ? samOwedCell : '',
    ];

    rows.push(row);
  });

  // If no transactions, add an empty placeholder row
  const rowCount = sortedTxns.length;
  const startDataRow = 2; // 1-indexed in Excel (row 2 is first data row)
  const endDataRow = rowCount > 0 ? startDataRow + rowCount - 1 : startDataRow;

  // Add Summary / Total Row (Row endDataRow + 2)
  const totalRowIdx = endDataRow + 2;
  const totalRow: any[] = [
    '',
    '',
    'TOTAL',
    '',
    rowCount > 0 ? { f: `SUM(E${startDataRow}:E${endDataRow})` } : 0,
    rowCount > 0 ? { f: `SUM(F${startDataRow}:F${endDataRow})` } : 0,
    '',
    rowCount > 0 ? { f: `SUM(H${startDataRow}:H${endDataRow})` } : 0,
    rowCount > 0 ? { f: `SUM(I${startDataRow}:I${endDataRow})` } : 0,
  ];

  // Leave a blank row
  rows.push([]);
  rows.push(totalRow);

  // Settlement Row (Net Balance = Rachel Owed to her - Sam Owed to him)
  const settlementRow: any[] = [
    '',
    '',
    'SETTLEMENT',
    `Net (${rachelName} vs ${samName})`,
    '',
    rowCount > 0 ? { f: `F${totalRowIdx}-I${totalRowIdx}` } : 0,
    '',
    '',
    '',
  ];
  rows.push(settlementRow);

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Set explicit column widths for readability in Excel
  ws['!cols'] = [
    { wch: 12 }, // A: Date
    { wch: 16 }, // B: Category
    { wch: 32 }, // C: Item
    { wch: 18 }, // D: Rachel Method
    { wch: 14 }, // E: Rachel Total
    { wch: 14 }, // F: Rachel Owed
    { wch: 18 }, // G: Sam Method
    { wch: 14 }, // H: Sam Total
    { wch: 14 }, // I: Sam Owed
  ];

  return ws;
}

/**
 * Generate a single month workbook.
 */
export function generateSingleMonthWorkbook(
  date: Date,
  transactions: Transaction[],
  categories: Category[],
  users: User[],
  accounts: Account[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const sheetName = getMonthSheetName(date);
  const ws = buildMonthWorksheet(sheetName, transactions, categories, users, accounts);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return wb;
}

/**
 * Generate a multi-tab workbook with all available historical months.
 */
export function generateAllMonthsWorkbook(
  allTransactions: Transaction[],
  categories: Category[],
  users: User[],
  accounts: Account[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Group transactions by month key (YYYY-MM)
  const monthMap = new Map<string, Transaction[]>();

  allTransactions.forEach((txn) => {
    if (!txn.date) return;
    const parsed = parseLocalDate(txn.date);
    const key = formatMonthKey(parsed.getFullYear(), parsed.getMonth() + 1);
    const list = monthMap.get(key) || [];
    list.push(txn);
    monthMap.set(key, list);
  });

  // Sort months chronologically
  const sortedMonthKeys = Array.from(monthMap.keys()).sort();

  if (sortedMonthKeys.length === 0) {
    const now = new Date();
    const sheetName = getMonthSheetName(now);
    const ws = buildMonthWorksheet(sheetName, [], categories, users, accounts);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    return wb;
  }

  sortedMonthKeys.forEach((mKey) => {
    const [yStr, mStr] = mKey.split('-');
    const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1, 12, 0, 0);
    const sheetName = getMonthSheetName(date);
    const txns = monthMap.get(mKey) || [];
    const ws = buildMonthWorksheet(sheetName, txns, categories, users, accounts);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  return wb;
}

/**
 * Save and share / download the generated workbook cross-platform.
 */
export async function saveAndShareWorkbook(wb: XLSX.WorkBook, filename: string): Promise<void> {
  const cleanFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;

  if (Platform.OS === 'web') {
    // Web: direct download
    XLSX.writeFile(wb, cleanFilename);
    return;
  }

  // React Native Mobile (iOS / Android): write to cache and trigger Share Sheet
  const base64Data = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
  const fileUri = `${FileSystem.cacheDirectory}${cleanFilename}`;

  await FileSystem.writeAsStringAsync(fileUri, base64Data, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: 'Export Expenses Spreadsheet',
      UTI: 'com.microsoft.excel.xlsx',
    });
  }
}

/**
 * Full export handler for single month.
 */
export async function exportSingleMonthExcel(
  date: Date,
  monthTransactions: Transaction[],
  categories: Category[],
  users: User[],
  accounts: Account[]
): Promise<string> {
  const sheetName = getMonthSheetName(date);
  const filename = `Expenses_${sheetName}.xlsx`;
  const wb = generateSingleMonthWorkbook(date, monthTransactions, categories, users, accounts);
  await saveAndShareWorkbook(wb, filename);
  return filename;
}

/**
 * Full export handler for all history across DB.
 */
export async function exportAllMonthsExcel(
  categories: Category[],
  users: User[],
  accounts: Account[]
): Promise<string> {
  const allTxns = await api.getTransactions();
  const filename = `Expenses_All_History_${format(new Date(), 'yyyyMMdd')}.xlsx`;
  const wb = generateAllMonthsWorkbook(allTxns, categories, users, accounts);
  await saveAndShareWorkbook(wb, filename);
  return filename;
}
