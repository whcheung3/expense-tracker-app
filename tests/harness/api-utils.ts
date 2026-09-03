import { __resetApiCaches } from '@/lib/api';

/** Drops api.ts's module-level memoisation so tests can't leak into each other. */
export function clearApiCaches(): void {
  __resetApiCaches();
}
