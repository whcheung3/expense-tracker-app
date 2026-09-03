# SPEC — Export to Excel (.xlsx) Feature

## 1. Overview
Provide an **Export to Excel (.xlsx)** feature that exports household expense data matching the exact multi-column layout, monthly tab conventions, and settlement formulas of the household's original spreadsheet.

---

## 2. Requirements & Acceptance Criteria

### AC1: Excel Format & 9-Column Layout
Each exported monthly sheet is named with uppercase 3-letter month + 4-digit year (e.g., `AUG2026`, `SEP2026`) and contains the following 9 columns (with #, Notes, and Spacer columns removed):
1. **Col A (`Date`)**: Transaction date formatted as `YYYY-MM-DD`.
2. **Col B (`Category`)**: Category name (e.g. `Grocery`, `Dining`, `Housing`, etc.).
3. **Col C (`Item`)**: Item / merchant name (e.g. `Costco Run`, `Sushi Dinner`).
4. **Col D (`Rachel Method`)**: Account/Card name if paid by Rachel, else empty.
5. **Col E (`Rachel Total`)**: Total amount paid by Rachel.
6. **Col F (`Rachel Owed`)**: Amount owed to Rachel by partner.
   - If 50/50 split: Excel formula `=E{row}/2`.
   - If all owed (100%): Excel formula `=E{row}`.
   - If none owed (0% / mine only): Value `0`.
   - If custom amount: Custom number value.
7. **Col G (`Sam Method`)**: Account/Card name if paid by Sam, else empty.
8. **Col H (`Sam Total`)**: Total amount paid by Sam.
9. **Col I (`Sam Owed`)**: Amount owed to Sam by partner.
   - If 50/50 split: Excel formula `=H{row}/2`.
   - If all owed (100%): Excel formula `=H{row}`.
   - If none owed (0% / mine only): Value `0`.
   - If custom amount: Custom number value.

### AC2: Summary & Settlement Formulas
Below the transactions rows:
- **Total Row**: Excel formulas summing Rachel Total (`=SUM(E2:E{n})`), Rachel Owed (`=SUM(F2:F{n})`), Sam Total (`=SUM(H2:H{n})`), Sam Owed (`=SUM(I2:I{n})`).
- **Settlement Net Balance Row**: Calculates the net settlement (`=F{totalRowIdx}-I{totalRowIdx}`) indicating the amount and direction of settlement.

### AC3: Single Month and All-Time Workbook Export
- **Export Current Month**: Generates an `.xlsx` file containing the active selected month tab (e.g. `Expenses_AUG2026.xlsx`).
- **Export All Months**: Queries all household transactions across all months and generates a multi-tab workbook with one tab per month in chronological order (e.g. `Expenses_Full_History.xlsx`).

### AC4: Multi-Platform Support (Web & iOS/Android Native)
- **Web / Mobile Web**: Direct browser download via Blob / SheetJS `writeFile`.
- **iOS / Android Native**: Generates file in cache directory via `expo-file-system` and triggers native iOS/Android system Share Sheet via `expo-sharing` (Save to Files, AirDrop, etc.).

### AC5: UI Integration
- Added an "Export Excel" action button in the **Tabular** screen header / toolbar alongside "Insert Row" and "Clear".
- Shows a clean modal/popover allowing the user to select **"Export Selected Month"** or **"Export All History"**, with progress indicator and toast notifications.

---

## 3. Architecture & File Plan
- `src/lib/excel-export.ts`: Core utility handling workbook generation, sheet formatting, formula generation, and cross-platform download/sharing.
- `src/components/ExportExcelModal.tsx`: Modal popover providing choices (Current Month vs Full History) and export progress state.
- `app/(tabs)/tabular.tsx`: Integration of Export button and modal in the Tabular ledger view.
- `tests/unit/lib/excel-export.test.ts`: Comprehensive unit tests verifying sheet structure, column alignments, formula references, and multi-user split logic.
