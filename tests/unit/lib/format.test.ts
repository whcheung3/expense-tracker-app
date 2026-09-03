/**
 * src/lib/format.ts is what every dollar figure on screen passes through, and
 * the values reaching it are messier than the type suggests: Supabase hands
 * numerics back as strings, an unset budget arrives as null, and a division can
 * produce NaN. All three formatters are en-CA — comma thousands separator, dot
 * decimal, ASCII hyphen for the minus sign.
 */
import { formatCurrency, formatExpenseDisplay, formatInt, formatMoney } from '@/lib/format';

describe('formatMoney', () => {
  it('groups thousands with commas and always shows two decimals', () => {
    expect(formatMoney(1234.5)).toBe('1,234.50');
    expect(formatMoney(1234567.891)).toBe('1,234,567.89');
    expect(formatMoney(999)).toBe('999.00');
  });

  it('formats zero as 0.00 rather than an empty string', () => {
    expect(formatMoney(0)).toBe('0.00');
  });

  it('keeps the minus sign in front of a negative amount', () => {
    expect(formatMoney(-1234.5)).toBe('-1,234.50');
  });

  it.each<[string, number | string | null | undefined]>([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
  ])('treats %s as zero', (_label, value) => {
    expect(formatMoney(value)).toBe('0.00');
  });

  it('formats the numeric strings Supabase returns for numeric columns', () => {
    expect(formatMoney('240.00')).toBe('240.00');
    expect(formatMoney('1234.5')).toBe('1,234.50');
    expect(formatMoney('-80')).toBe('-80.00');
  });

  it.each<[string, number | string]>([
    ['NaN', NaN],
    ['a non-numeric string', 'abc'],
    ['a stray dollar sign', '$12.00'],
  ])('falls back to 0.00 for %s', (_label, value) => {
    expect(formatMoney(value)).toBe('0.00');
  });

  it('honours a custom decimals argument', () => {
    expect(formatMoney(1234.5678, 3)).toBe('1,234.568');
    expect(formatMoney(1234.5, 4)).toBe('1,234.5000');
  });

  it('drops the decimal point entirely when asked for zero decimals', () => {
    expect(formatMoney(1234.4, 0)).toBe('1,234');
    expect(formatMoney(1234.6, 0)).toBe('1,235');
  });

  it('falls back to a bare 0 when the value is unusable and zero decimals are asked for', () => {
    // The '0.00' fallback would be wrong at this precision, so the guard has its
    // own zero-decimal branch.
    expect(formatMoney(NaN, 0)).toBe('0');
    expect(formatMoney('abc', 0)).toBe('0');
    expect(formatMoney(null, 0)).toBe('0');
  });

  it('rounds a half cent away from zero', () => {
    // Intl rounds the shortest decimal representation, so 1.005 goes up here
    // even though (1.005).toFixed(2) gives '1.00'.
    expect(formatMoney(1.005)).toBe('1.01');
    expect(formatMoney(2.675)).toBe('2.68');
    expect(formatMoney(-1.005)).toBe('-1.01');
  });
});

describe('formatCurrency', () => {
  it('puts the dollar sign in front of a grouped amount', () => {
    expect(formatCurrency(1234.5)).toBe('$1,234.50');
    expect(formatCurrency(0)).toBe('$0.00');
  });

  it('places the minus sign before the dollar sign, not after it', () => {
    // The whole reason this function is not just `'$' + formatMoney(v)`.
    expect(formatCurrency(-1234.5)).toBe('-$1,234.50');
    expect(formatCurrency(-1234.5)).not.toContain('$-');
  });

  it.each<[string, number | string | null | undefined]>([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['NaN', NaN],
    ['a non-numeric string', 'abc'],
  ])('shows $0.00 for %s', (_label, value) => {
    expect(formatCurrency(value)).toBe('$0.00');
  });

  it('formats a numeric string from the database, sign and all', () => {
    expect(formatCurrency('240.00')).toBe('$240.00');
    expect(formatCurrency('-240.5')).toBe('-$240.50');
  });

  it('honours a custom decimals argument on both signs', () => {
    expect(formatCurrency(1234, 0)).toBe('$1,234');
    expect(formatCurrency(-1234, 0)).toBe('-$1,234');
    expect(formatCurrency(1234.5678, 3)).toBe('$1,234.568');
  });

  it('honours a custom prefix', () => {
    expect(formatCurrency(1234.5, 2, 'CA$')).toBe('CA$1,234.50');
    expect(formatCurrency(-1234.5, 2, 'CA$')).toBe('-CA$1,234.50');
    expect(formatCurrency(1234.5, 2, '')).toBe('1,234.50');
  });

  it('rounds a half cent away from zero on both signs', () => {
    expect(formatCurrency(1.005)).toBe('$1.01');
    expect(formatCurrency(-1.005)).toBe('-$1.01');
  });

  it('keeps the minus sign on a negative that rounds away to zero', () => {
    // Sign and magnitude are decided independently, so a fraction of a cent
    // still reads as negative. Worth pinning: a settlement of -$0.004 must not
    // silently flip to a positive-looking $0.00.
    expect(formatCurrency(-0.004)).toBe('-$0.00');
  });
});

describe('formatInt', () => {
  it('groups thousands and shows no decimals at all', () => {
    expect(formatInt(1234567)).toBe('1,234,567');
    expect(formatInt(4200)).toBe('4,200');
    expect(formatInt(0)).toBe('0');
  });

  it('rounds a fractional value to the nearest whole number', () => {
    expect(formatInt(1234.4)).toBe('1,234');
    expect(formatInt(1234.6)).toBe('1,235');
    expect(formatInt(-1234.5)).toBe('-1,235');
  });

  it('accepts the numeric strings the database returns', () => {
    expect(formatInt('4200')).toBe('4,200');
    expect(formatInt('-1234.6')).toBe('-1,235');
  });

  it.each<[string, number | string | null | undefined]>([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['NaN', NaN],
    ['a non-numeric string', 'abc'],
  ])('falls back to a bare 0 for %s', (_label, value) => {
    expect(formatInt(value)).toBe('0');
  });
});

describe('formatExpenseDisplay', () => {
  it('formats regular positive expenses with a minus sign', () => {
    const res = formatExpenseDisplay(178.56);
    expect(res.text).toBe('-$178.56');
    expect(res.isRefund).toBe(false);
    expect(res.isZero).toBe(false);
  });

  it('formats negative refund / return amounts with a plus sign', () => {
    const res = formatExpenseDisplay(-19.21);
    expect(res.text).toBe('+$19.21');
    expect(res.isRefund).toBe(true);
    expect(res.isZero).toBe(false);
  });

  it('formats zero amounts cleanly as $0.00', () => {
    const res = formatExpenseDisplay(0);
    expect(res.text).toBe('$0.00');
    expect(res.isRefund).toBe(false);
    expect(res.isZero).toBe(true);
  });

  it('handles numeric strings from the database', () => {
    expect(formatExpenseDisplay('45.20').text).toBe('-$45.20');
    expect(formatExpenseDisplay('-45.20').text).toBe('+$45.20');
    expect(formatExpenseDisplay('0.00').text).toBe('$0.00');
  });
});
