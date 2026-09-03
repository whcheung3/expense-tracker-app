/**
 * In-memory stand-in for the Supabase client.
 *
 * `src/lib/api.ts` talks to Supabase through its chainable query builder, so a
 * pile of `jest.fn()` stubs would only ever prove that api.ts calls the methods
 * it calls. This fake actually *executes* the query — filters, multi-key
 * ordering, ranges, projections, inserts, updates, deletes — against plain
 * arrays. That means a test can insert a transaction through the real api layer
 * and then read it back through the real api layer, and the assertions are
 * about behaviour rather than about call arguments.
 *
 * It is wired in by mocking `@supabase/supabase-js`'s `createClient` (see
 * test/setup.tsx), so every module that imports `src/lib/supabase` — api.ts,
 * app-store.ts, and anything downstream — transparently gets this instead. No
 * network, no credentials, no real household data.
 */

export type Row = Record<string, any>;

export type TableName =
  | 'users'
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'category_budgets'
  | 'income_records';

export type FakeDb = Record<TableName, Row[]>;

export type QueryOp = 'select' | 'insert' | 'update' | 'delete';

interface FailureRule {
  table: TableName;
  op?: QueryOp;
  error: { message: string; code?: string; details?: string };
  /** Consumed after one matching query when true. */
  once: boolean;
}

const TABLES: TableName[] = [
  'users',
  'accounts',
  'categories',
  'transactions',
  'category_budgets',
  'income_records',
];

function emptyDb(): FakeDb {
  return {
    users: [],
    accounts: [],
    categories: [],
    transactions: [],
    category_budgets: [],
    income_records: [],
  };
}

/** Deep-ish clone so callers can never mutate the store by holding a result. */
function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

// ---------------------------------------------------------------------------
// Realtime channel
// ---------------------------------------------------------------------------

export interface FakeChannel {
  name: string;
  subscribed: boolean;
  listeners: Array<{ event: string; table?: string; callback: (payload: any) => void }>;
  on(type: string, filter: any, callback: (payload: any) => void): FakeChannel;
  subscribe(callback?: (status: string) => void): FakeChannel;
  unsubscribe(): Promise<'ok'>;
}

// ---------------------------------------------------------------------------
// Query builder
// ---------------------------------------------------------------------------

type Comparator = (row: Row) => boolean;

interface OrderSpec {
  column: string;
  ascending: boolean;
}

class FakeQueryBuilder implements PromiseLike<{ data: any; error: any }> {
  private op: QueryOp = 'select';
  private columns = '*';
  private payload: Row | Row[] | null = null;
  private comparators: Comparator[] = [];
  private orders: OrderSpec[] = [];
  private rangeSpec: { from: number; to: number } | null = null;
  private limitCount: number | null = null;
  private rowMode: 'many' | 'single' | 'maybeSingle' = 'many';
  /** insert/update/delete only return rows when .select() was chained. */
  private returnsRows = false;

  constructor(
    private readonly store: FakeSupabaseClient,
    private readonly table: TableName
  ) {}

  // -- terminal-ish verbs ----------------------------------------------------

  select(columns = '*'): this {
    if (this.op === 'select') {
      this.columns = columns;
    } else {
      // .insert(...).select() / .update(...).eq(...).select()
      this.returnsRows = true;
      this.columns = columns;
    }
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }

  upsert(payload: Row | Row[]): this {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.op = 'update';
    this.payload = payload;
    return this;
  }

  delete(): this {
    this.op = 'delete';
    return this;
  }

  // -- filters ---------------------------------------------------------------

  eq(column: string, value: any): this {
    this.comparators.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: any): this {
    this.comparators.push((row) => row[column] !== value);
    return this;
  }

  gt(column: string, value: any): this {
    this.comparators.push((row) => row[column] > value);
    return this;
  }

  gte(column: string, value: any): this {
    this.comparators.push((row) => row[column] >= value);
    return this;
  }

  lt(column: string, value: any): this {
    this.comparators.push((row) => row[column] < value);
    return this;
  }

  lte(column: string, value: any): this {
    this.comparators.push((row) => row[column] <= value);
    return this;
  }

  in(column: string, values: any[]): this {
    this.comparators.push((row) => values.includes(row[column]));
    return this;
  }

  like(column: string, pattern: string): this {
    const rx = new RegExp('^' + pattern.replace(/%/g, '.*') + '$');
    this.comparators.push((row) => rx.test(String(row[column] ?? '')));
    return this;
  }

  ilike(column: string, pattern: string): this {
    const rx = new RegExp('^' + pattern.replace(/%/g, '.*') + '$', 'i');
    this.comparators.push((row) => rx.test(String(row[column] ?? '')));
    return this;
  }

  is(column: string, value: any): this {
    this.comparators.push((row) => (row[column] ?? null) === value);
    return this;
  }

  /** Mirrors PostgREST `.not(column, operator, value)`; only `is` is used today. */
  not(column: string, operator: string, value: any): this {
    if (operator === 'is') {
      this.comparators.push((row) => (row[column] ?? null) !== value);
    } else if (operator === 'eq') {
      this.comparators.push((row) => row[column] !== value);
    } else {
      throw new Error(`fake-supabase: unsupported .not() operator "${operator}"`);
    }
    return this;
  }

  // -- shaping ---------------------------------------------------------------

  order(column: string, options?: { ascending?: boolean }): this {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  range(from: number, to: number): this {
    this.rangeSpec = { from, to };
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  single(): this {
    this.rowMode = 'single';
    return this;
  }

  maybeSingle(): this {
    this.rowMode = 'maybeSingle';
    return this;
  }

  // -- execution -------------------------------------------------------------

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve()
      .then(() => this.execute())
      .then(onfulfilled, onrejected);
  }

  private execute(): { data: any; error: any } {
    this.store.recordQuery({ table: this.table, op: this.op });

    const failure = this.store.consumeFailure(this.table, this.op);
    if (failure) {
      return { data: null, error: failure };
    }

    switch (this.op) {
      case 'select':
        return this.runSelect();
      case 'insert':
        return this.runInsert();
      case 'update':
        return this.runUpdate();
      case 'delete':
        return this.runDelete();
      default:
        return { data: null, error: { message: `unsupported op ${this.op}` } };
    }
  }

  private matchingRows(): Row[] {
    return this.store
      .rows(this.table)
      .filter((row) => this.comparators.every((matches) => matches(row)));
  }

  private applyOrder(rows: Row[]): Row[] {
    if (this.orders.length === 0) return rows;
    // Stable multi-key sort: the first .order() call is the primary key, which
    // is how PostgREST chains them.
    return [...rows].sort((a, b) => {
      for (const { column, ascending } of this.orders) {
        const av = a[column];
        const bv = b[column];
        if (av === bv) continue;
        // NULLs sort last ascending, first descending — matching Postgres defaults.
        if (av === null || av === undefined) return ascending ? 1 : -1;
        if (bv === null || bv === undefined) return ascending ? -1 : 1;
        const cmp = av < bv ? -1 : 1;
        return ascending ? cmp : -cmp;
      }
      return 0;
    });
  }

  private project(rows: Row[]): Row[] {
    if (this.columns === '*' || !this.columns.trim()) return rows;
    const keys = this.columns
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    return rows.map((row) => {
      const picked: Row = {};
      for (const key of keys) picked[key] = row[key];
      return picked;
    });
  }

  private shapeResult(rows: Row[]): { data: any; error: any } {
    if (this.rowMode === 'single') {
      if (rows.length !== 1) {
        return {
          data: null,
          error: {
            message: 'JSON object requested, multiple (or no) rows returned',
            code: 'PGRST116',
          },
        };
      }
      return { data: clone(rows[0]), error: null };
    }
    if (this.rowMode === 'maybeSingle') {
      if (rows.length > 1) {
        return {
          data: null,
          error: { message: 'multiple rows returned', code: 'PGRST116' },
        };
      }
      return { data: rows.length === 1 ? clone(rows[0]) : null, error: null };
    }
    return { data: clone(rows), error: null };
  }

  private runSelect(): { data: any; error: any } {
    let rows = this.applyOrder(this.matchingRows());
    if (this.rangeSpec) {
      rows = rows.slice(this.rangeSpec.from, this.rangeSpec.to + 1);
    }
    if (this.limitCount !== null) {
      rows = rows.slice(0, this.limitCount);
    }
    return this.shapeResult(this.project(rows));
  }

  private runInsert(): { data: any; error: any } {
    const incoming = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
    const inserted = incoming.map((raw) => this.store.insertRow(this.table, raw));
    if (!this.returnsRows) return { data: null, error: null };
    return this.shapeResult(this.project(inserted));
  }

  private runUpdate(): { data: any; error: any } {
    const targets = this.matchingRows();
    const now = this.store.nowIso();
    for (const row of targets) {
      Object.assign(row, clone(this.payload ?? {}));
      if ('updated_at' in row) row.updated_at = now;
    }
    if (!this.returnsRows) return { data: null, error: null };
    return this.shapeResult(this.project(this.applyOrder(targets)));
  }

  private runDelete(): { data: any; error: any } {
    const targets = this.matchingRows();
    const ids = new Set(targets);
    this.store.replaceRows(
      this.table,
      this.store.rows(this.table).filter((row) => !ids.has(row))
    );
    if (!this.returnsRows) return { data: null, error: null };
    return this.shapeResult(this.project(targets));
  }
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export class FakeSupabaseClient {
  private db: FakeDb = emptyDb();
  private failures: FailureRule[] = [];
  private idCounters: Record<string, number> = {};
  private clockMs = Date.parse('2026-08-15T12:00:00-04:00');

  /** Every query the app has run this test, in order. Handy for cache assertions. */
  readonly queryLog: Array<{ table: TableName; op: QueryOp }> = [];

  readonly channels: FakeChannel[] = [];

  // -- seeding / inspection --------------------------------------------------

  reset(seed: Partial<FakeDb> = {}): void {
    this.db = emptyDb();
    for (const table of TABLES) {
      this.db[table] = clone(seed[table] ?? []);
    }
    this.failures = [];
    this.idCounters = {};
    this.queryLog.length = 0;
    this.channels.length = 0;
    this.clockMs = Date.parse('2026-08-15T12:00:00-04:00');
  }

  rows(table: TableName): Row[] {
    return this.db[table];
  }

  /** A detached copy — safe to assert against without risk of mutating state. */
  snapshot(table: TableName): Row[] {
    return clone(this.db[table]);
  }

  replaceRows(table: TableName, rows: Row[]): void {
    this.db[table] = rows;
  }

  recordQuery(entry: { table: TableName; op: QueryOp }): void {
    this.queryLog.push(entry);
  }

  countQueries(table: TableName, op?: QueryOp): number {
    return this.queryLog.filter((q) => q.table === table && (!op || q.op === op)).length;
  }

  clearQueryLog(): void {
    this.queryLog.length = 0;
  }

  nowIso(): string {
    // Monotonic so created_at ordering is deterministic between inserts.
    this.clockMs += 1000;
    return new Date(this.clockMs).toISOString();
  }

  insertRow(table: TableName, raw: Row): Row {
    const next = (this.idCounters[table] = (this.idCounters[table] ?? 0) + 1);
    const now = this.nowIso();
    const row: Row = {
      id: raw.id ?? `${table}-generated-${next}`,
      created_at: raw.created_at ?? now,
      ...clone(raw),
    };
    if (table === 'transactions' && row.updated_at === undefined) {
      row.updated_at = now;
    }
    this.db[table].push(row);
    return row;
  }

  // -- failure injection -----------------------------------------------------

  /** Make the next matching query fail, then behave normally again. */
  failNext(table: TableName, op: QueryOp, message = 'fake supabase failure'): void {
    this.failures.push({ table, op, error: { message }, once: true });
  }

  /** Make every matching query fail until `reset()` or `clearFailures()`. */
  failAlways(table: TableName, op: QueryOp, message = 'fake supabase failure'): void {
    this.failures.push({ table, op, error: { message }, once: false });
  }

  clearFailures(): void {
    this.failures = [];
  }

  consumeFailure(table: TableName, op: QueryOp): FailureRule['error'] | null {
    const index = this.failures.findIndex(
      (rule) => rule.table === table && (!rule.op || rule.op === op)
    );
    if (index === -1) return null;
    const rule = this.failures[index];
    if (rule.once) this.failures.splice(index, 1);
    return rule.error;
  }

  // -- supabase-js surface ---------------------------------------------------

  from(table: TableName): FakeQueryBuilder {
    if (!TABLES.includes(table)) {
      throw new Error(`fake-supabase: unknown table "${table}"`);
    }
    return new FakeQueryBuilder(this, table);
  }

  channel(name: string): FakeChannel {
    const existing = this.channels.find((c) => c.name === name);
    if (existing) return existing;

    const channel: FakeChannel = {
      name,
      subscribed: false,
      listeners: [],
      on(type: string, filter: any, callback: (payload: any) => void) {
        this.listeners.push({ event: filter?.event ?? type, table: filter?.table, callback });
        return this;
      },
      subscribe(callback?: (status: string) => void) {
        this.subscribed = true;
        callback?.('SUBSCRIBED');
        return this;
      },
      async unsubscribe() {
        this.subscribed = false;
        return 'ok' as const;
      },
    };
    this.channels.push(channel);
    return channel;
  }

  removeChannel(channel: FakeChannel): Promise<'ok'> {
    const index = this.channels.indexOf(channel);
    if (index >= 0) this.channels.splice(index, 1);
    if (channel) channel.subscribed = false;
    return Promise.resolve('ok');
  }

  removeAllChannels(): Promise<'ok'[]> {
    const all = [...this.channels];
    this.channels.length = 0;
    return Promise.resolve(all.map(() => 'ok' as const));
  }

  /** Push a realtime postgres_changes event at every subscriber of `table`. */
  emitRealtimeChange(
    table: TableName,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE' = 'INSERT',
    record: Row = {}
  ): void {
    for (const channel of this.channels) {
      if (!channel.subscribed) continue;
      for (const listener of channel.listeners) {
        if (listener.table && listener.table !== table) continue;
        if (listener.event !== '*' && listener.event !== eventType) continue;
        listener.callback({
          eventType,
          schema: 'public',
          table,
          new: record,
          old: {},
        });
      }
    }
  }

  readonly auth = {
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({ error: null }),
  };
}

/**
 * One client for the whole test file — `src/lib/supabase.ts` builds its client
 * at import time, so the instance has to outlive individual `reset()` calls.
 */
export const fakeSupabase = new FakeSupabaseClient();

export function getFakeClient(): FakeSupabaseClient {
  return fakeSupabase;
}
