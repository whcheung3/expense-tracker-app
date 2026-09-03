import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  'https://xsfocivtrfptimzbbjsd.supabase.co';
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_F3H5w7ZEFPur9ylxYIMKKA_S-fCnXOg';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const TEST_TXN_PREFIX = '[E2E-TEST]';

/**
 * Clean up all E2E test transactions created during test runs.
 * Strictly guarantees that no production/household data is touched.
 */
export async function cleanupE2ETestData(): Promise<number> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .delete()
      .ilike('item', `${TEST_TXN_PREFIX}%`)
      .select('id');

    if (error) {
      console.warn('E2E Cleanup notice:', error.message);
      return 0;
    }

    const count = data?.length || 0;
    if (count > 0) {
      console.log(`[E2E Teardown] Cleaned up ${count} test transaction(s).`);
    }
    return count;
  } catch (e) {
    console.warn('E2E Cleanup error:', e);
    return 0;
  }
}
