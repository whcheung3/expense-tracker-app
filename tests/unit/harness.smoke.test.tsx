/**
 * Proves the test harness itself works: pure modules import, the fake Supabase
 * really executes queries through the real api layer, and a component that
 * mixes React Native primitives with raw DOM renders under jsdom.
 */
import React from 'react';
import { render, screen } from '@harness/test-utils';
import { formatCurrency } from '@/lib/format';
import { api } from '@/lib/api';
import { fakeSupabase } from '@harness/fake-supabase';
import { Header } from '@/components/Header';

describe('harness', () => {
  it('runs pure library code', () => {
    expect(formatCurrency(1234.5)).toBe('$1,234.50');
  });

  it('reaches the fake Supabase through the real api layer', async () => {
    const users = await api.getUsers();
    expect(users.map((u) => u.name)).toEqual(['Rachel', 'Sam']);

    const aug = await api.getTransactionsByMonth(2026, 8);
    expect(aug).toHaveLength(5);
    expect(aug[0].date).toBe('2026-08-25');
  });

  it('round-trips a write', async () => {
    const inserted = await api.insertTransaction({
      date: '2026-08-20',
      item: 'Smoke Test',
      category_id: 'category-grocery',
      paid_by: 'user-sam',
      account_id: 'account-sam-avion',
      total_amount: 12.34,
      owed_amount: null,
      notes: null,
    } as any);

    expect(inserted.id).toBeTruthy();
    expect(await api.getTransactionById(inserted.id)).toMatchObject({ item: 'Smoke Test' });
    expect(fakeSupabase.rows('transactions')).toHaveLength(10);
  });

  it('renders a component to real DOM', () => {
    render(<Header title="Good morning, Sam" subtitle="August 2026 overview" />);
    expect(screen.getByText('Good morning, Sam')).toBeInTheDocument();
  });

  it('pins the timezone', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Toronto');
  });
});
