import { isSameMonth } from 'date-fns';

/**
 * Safely parses a 'YYYY-MM-DD' date string into a local Date object without UTC midnight timezone shift.
 */
export function parseLocalDate(dateStr: string | Date | null | undefined): Date {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;
  
  const s = String(dateStr).trim();
  if (s.length >= 10 && s.includes('-')) {
    const parts = s.substring(0, 10).split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1; // 0-indexed
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d, 12, 0, 0); // Set to noon local time
      }
    }
  }
  
  return new Date(s);
}

/**
 * Checks if a transaction date string 'YYYY-MM-DD' belongs to the given target Date month.
 */
export function isTxnInMonth(dateStr: string, targetDate: Date): boolean {
  if (!dateStr) return false;
  const targetYear = targetDate.getFullYear();
  const targetMonth = targetDate.getMonth() + 1; // 1-12
  
  const s = String(dateStr).trim();
  if (s.length >= 7 && s.includes('-')) {
    const parts = s.substring(0, 7).split('-');
    if (parts.length === 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return y === targetYear && m === targetMonth;
    }
  }
  
  return isSameMonth(parseLocalDate(dateStr), targetDate);
}

/**
 * Formats year + month (1-indexed) into a 'YYYY-MM' cache key.
 */
export function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Returns a time-of-day greeting based on the current hour in Toronto (America/Toronto).
 */
export const getTorontoGreeting = () => {
  try {
    const torontoTimeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Toronto',
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const hour = parseInt(torontoTimeStr, 10);
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    return 'Good evening';
  } catch {
    const localHour = new Date().getHours();
    if (localHour >= 5 && localHour < 12) return 'Good morning';
    if (localHour >= 12 && localHour < 17) return 'Good afternoon';
    return 'Good evening';
  }
};
