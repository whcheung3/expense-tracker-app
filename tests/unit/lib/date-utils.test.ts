/**
 * src/lib/date-utils.ts exists to dodge one specific bug: the JS engine reads a
 * bare 'YYYY-MM-DD' as *UTC* midnight, which in America/Toronto (UTC-4/-5) is
 * the evening of the day before. A transaction dated 2026-08-01 would then
 * render — and get bucketed — as July 31. Timezone correctness is therefore the
 * feature, not an implementation detail, so every assertion below reads the
 * *local* calendar fields rather than epoch milliseconds. The suite pins
 * TZ=America/Toronto in test/global-setup.js.
 */
import { isTxnInMonth, parseLocalDate } from '@/lib/date-utils';
import { freezeTime } from '@harness/test-utils';

/** The calendar day as a human in Toronto would read it off the clock. */
function localYmd(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

/** A local-noon Date, the same shape the app's month selector holds. */
function localMonth(year: number, month1to12: number): Date {
  return new Date(year, month1to12 - 1, 1, 12, 0, 0);
}

describe('parseLocalDate', () => {
  it('keeps the calendar day of a YYYY-MM-DD string instead of shifting it back one', () => {
    // The regression this module was written for: the first of the month is the
    // worst case, because a UTC-midnight parse rolls it into the previous month.
    expect(new Date('2026-08-01').getDate()).toBe(31); // what the bug looks like

    const parsed = parseLocalDate('2026-08-01');

    expect(localYmd(parsed)).toBe('2026-08-01');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(7); // August, 0-indexed
    expect(parsed.getDate()).toBe(1);
  });

  it('anchors the parsed date at local noon so a whole-day offset cannot move it', () => {
    const parsed = parseLocalDate('2026-08-14');

    expect(parsed.getHours()).toBe(12);
    expect(parsed.getMinutes()).toBe(0);
    expect(parsed.getSeconds()).toBe(0);
  });

  it('reads the calendar day off a full ISO timestamp rather than its UTC instant', () => {
    // 02:30Z on Aug 1 is 22:30 on Jul 31 in Toronto. The stored date column says
    // August 1, and that is the day the user filed the expense under.
    expect(new Date('2026-08-01T02:30:00.000Z').getDate()).toBe(31);

    expect(localYmd(parseLocalDate('2026-08-01T02:30:00.000Z'))).toBe('2026-08-01');
  });

  it('returns the very same Date instance when it is handed a Date', () => {
    const original = new Date(2026, 7, 14, 9, 30, 0);

    expect(parseLocalDate(original)).toBe(original);
  });

  it.each<[string, string | null | undefined]>([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
  ])('falls back to the current local date when the value is %s', (_label, value) => {
    // freezeTime pins the clock, so "current date" is an assertable value rather
    // than whatever day the suite happens to run on.
    freezeTime('2026-08-15T12:00:00-04:00');

    const parsed = parseLocalDate(value);

    expect(Number.isNaN(parsed.getTime())).toBe(false);
    expect(localYmd(parsed)).toBe('2026-08-15');
  });

  it('returns an Invalid Date for a string that is shaped like a date but is not one', () => {
    const parsed = parseLocalDate('not-a-date');

    expect(Number.isNaN(parsed.getTime())).toBe(true);
  });

  it('rolls out-of-range numeric parts forward rather than rejecting them', () => {
    // Month 13 / day 45 reach the Date constructor as-is, which normalises them.
    // Documented here because it is the one malformed input that does *not*
    // surface as an Invalid Date.
    expect(localYmd(parseLocalDate('2026-13-45'))).toBe('2027-02-14');
  });

  it('lands on the right calendar day when the clocks spring forward', () => {
    // 2026-03-08 is the DST start in Toronto: 02:00 EST jumps to 03:00 EDT.
    expect(new Date('2026-03-08').getDate()).toBe(7); // UTC parse lands on the 7th

    const parsed = parseLocalDate('2026-03-08');

    expect(localYmd(parsed)).toBe('2026-03-08');
    expect(parsed.getHours()).toBe(12); // noon survives the missing hour
  });

  it('lands on the right calendar day when the clocks fall back', () => {
    // 2026-11-01 is the DST end in Toronto: 02:00 EDT repeats as 01:00 EST.
    expect(new Date('2026-11-01').getDate()).toBe(31); // UTC parse lands in October

    const parsed = parseLocalDate('2026-11-01');

    expect(localYmd(parsed)).toBe('2026-11-01');
    expect(parsed.getHours()).toBe(12); // noon survives the repeated hour
  });
});

describe('isTxnInMonth', () => {
  it('matches a transaction dated inside the selected month', () => {
    expect(isTxnInMonth('2026-08-14', localMonth(2026, 8))).toBe(true);
  });

  it('rejects a transaction from a different month of the same year', () => {
    expect(isTxnInMonth('2026-07-18', localMonth(2026, 8))).toBe(false);
  });

  it('rejects the same month of a different year', () => {
    expect(isTxnInMonth('2025-08-14', localMonth(2026, 8))).toBe(false);
  });

  it('keeps December out of the January that follows it', () => {
    expect(isTxnInMonth('2025-12-31', localMonth(2026, 1))).toBe(false);
  });

  it('keeps January out of the December that precedes it', () => {
    expect(isTxnInMonth('2026-01-01', localMonth(2025, 12))).toBe(false);
  });

  it('matches December against its own December', () => {
    expect(isTxnInMonth('2025-12-31', localMonth(2025, 12))).toBe(true);
  });

  it('matches a zero-padded single-digit month', () => {
    expect(isTxnInMonth('2026-03-05', localMonth(2026, 3))).toBe(true);
    expect(isTxnInMonth('2026-03-05', localMonth(2026, 4))).toBe(false);
  });

  it('reads a leading-zero month as decimal rather than octal', () => {
    // '08' and '09' are the pair that a radix-less parseInt used to mangle.
    expect(isTxnInMonth('2026-08-02', localMonth(2026, 8))).toBe(true);
    expect(isTxnInMonth('2026-09-30', localMonth(2026, 9))).toBe(true);
    expect(isTxnInMonth('2026-09-30', localMonth(2026, 8))).toBe(false);
  });

  it('returns false for an empty date string', () => {
    expect(isTxnInMonth('', localMonth(2026, 8))).toBe(false);
  });

  it('matches a full ISO timestamp by the month in its date part', () => {
    expect(isTxnInMonth('2026-08-31T23:00:00.000Z', localMonth(2026, 8))).toBe(true);
  });

  it('trusts the date part of a timestamp over the local instant it encodes', () => {
    // 02:00Z on Sep 1 is 22:00 on Aug 31 in Toronto, but the row's date column
    // says September, so that is the month the transaction belongs to.
    expect(new Date('2026-09-01T02:00:00.000Z').getMonth()).toBe(7); // locally August

    expect(isTxnInMonth('2026-09-01T02:00:00.000Z', localMonth(2026, 9))).toBe(true);
    expect(isTxnInMonth('2026-09-01T02:00:00.000Z', localMonth(2026, 8))).toBe(false);
  });

  it('falls through to the date-fns comparison for a string too short to slice a month from', () => {
    // Six characters never reach the 'YYYY-MM' fast path, so this goes through
    // parseLocalDate -> new Date('2026-8'), which resolves to local Aug 1 2026.
    expect(isTxnInMonth('2026-8', localMonth(2026, 8))).toBe(true);
    expect(isTxnInMonth('2026-8', localMonth(2026, 7))).toBe(false);
  });

  it('inherits the UTC shift on the fallback path, which is exactly what the fast path avoids', () => {
    // A bare year is an ISO date-only form, so it parses as UTC midnight and
    // lands on Dec 31 2025 in Toronto. Kept as a test because it shows what
    // every date would do without the 'YYYY-MM' prefix check above.
    expect(isTxnInMonth('2026', localMonth(2025, 12))).toBe(true);
    expect(isTxnInMonth('2026', localMonth(2026, 1))).toBe(false);
  });

  it('returns false for a date string it cannot parse at all', () => {
    expect(isTxnInMonth('20260814', localMonth(2026, 8))).toBe(false);
    expect(isTxnInMonth('nonsense', localMonth(2026, 8))).toBe(false);
  });
});
