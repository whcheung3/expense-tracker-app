/**
 * Utility functions for thousand-digit separated currency and number formatting.
 */

export function formatMoney(val: number | string | null | undefined, decimals = 2): string {
  const num = typeof val === 'number' ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return decimals > 0 ? (0).toFixed(decimals) : '0';
  return num.toLocaleString('en-CA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCurrency(
  val: number | string | null | undefined,
  decimals = 2,
  prefix = '$'
): string {
  const isNegative = typeof val === 'number' ? val < 0 : parseFloat(String(val || 0)) < 0;
  const absMoney = formatMoney(Math.abs(typeof val === 'number' ? val : parseFloat(String(val || 0))), decimals);
  return isNegative ? `-${prefix}${absMoney}` : `${prefix}${absMoney}`;
}

export function formatInt(val: number | string | null | undefined): string {
  return formatMoney(val, 0);
}

/**
 * Formats transaction expense amounts for list and row displays:
 * - Normal expenses (> 0) => "-$178.56" (outgoing)
 * - Negative amounts (< 0) => "+$19.21" (refund / return incoming)
 * - Zero amounts (=== 0) => "$0.00"
 */
export function formatExpenseDisplay(
  val: number | string | null | undefined,
  decimals = 2,
  prefix = '$'
): { text: string; isRefund: boolean; isZero: boolean } {
  const num = typeof val === 'number' ? val : parseFloat(String(val || 0));
  if (isNaN(num) || num === 0) {
    return { text: `${prefix}${formatMoney(0, decimals)}`, isRefund: false, isZero: true };
  }
  if (num < 0) {
    return { text: `+${prefix}${formatMoney(Math.abs(num), decimals)}`, isRefund: true, isZero: false };
  }
  return { text: `-${prefix}${formatMoney(num, decimals)}`, isRefund: false, isZero: false };
}
