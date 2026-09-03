/**
 * @supabase/supabase-js stand-in.
 *
 * `createClient` hands back the shared in-memory fake, so `src/lib/supabase.ts`
 * exports it and every consumer downstream — api.ts, app-store.ts — is talking
 * to the fake without knowing it. No network, no credentials, no real data.
 */
import { getFakeClient } from '../fake-supabase';

export function createClient() {
  return getFakeClient();
}

export class RealtimeChannel {}
