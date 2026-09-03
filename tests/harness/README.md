# Test harness

`npm test` · `npm run test:watch` · `npm run test:coverage` · `npm run typecheck`

## What runs where

Tests execute under **`jest-expo/web`**: a jsdom environment with
`react-native` aliased to `react-native-web`. That is the renderer the real app
uses — the screens render raw `<div>`, `<input>` and `<button>` alongside RN
primitives and reach for `document`/`window` — so a component test asserts
against the same DOM a user sees.

Because the output is DOM, component tests use **`@testing-library/react`**
(not `@testing-library/react-native`). `testID` on an RN component arrives in
the DOM as `data-testid`, so `getByTestId` works either way.

All tests live in `tests/unit/`, deliberately outside `app/` so expo-router can
never mistake one for a route.

```
tests/unit/lib/         pure modules in src/lib
tests/unit/components/  src/components
tests/unit/screens/     app/(tabs)
```

## The fake Supabase

`tests/harness/fake-supabase.ts` is an in-memory database that really executes the
query builder — filters, multi-key ordering, `.range`, `.limit`, projections,
`.single`/`.maybeSingle`, inserts, updates, deletes, and realtime channels.

It is installed by mocking `@supabase/supabase-js`'s `createClient`
(`tests/harness/setup.ts`), so **every** module that reaches Supabase gets it
transparently. There is no network access and no real household data anywhere
in the suite.

```ts
import { fakeSupabase } from '@harness/fake-supabase';

fakeSupabase.rows('transactions');           // live rows (mutable)
fakeSupabase.snapshot('accounts');           // detached copy, safe to assert on
fakeSupabase.countQueries('transactions');   // did the cache actually avoid a fetch?
fakeSupabase.clearQueryLog();
fakeSupabase.failNext('transactions', 'insert', 'boom');   // one failure
fakeSupabase.failAlways('accounts', 'select');             // until reset
fakeSupabase.emitRealtimeChange('transactions', 'INSERT'); // drive the subscription
```

## Fixtures

`test/fixtures.ts` holds one deterministic household matching
`database/init.sql`: **Sam** (`me`, per `PRIMARY_USER_NAME`) and **Rachel**
(partner), 19 categories, 10 accounts, and three months of transactions.

August 2026 is the interesting month — it contains every split shape
(50/50 via `owed_amount: null`, personal via `0`, and two customs) and settles
to **Sam owes Rachel $40.00**.

```ts
import { USER_SAM, ACCOUNTS, AUG_2026_TRANSACTIONS, categoryId, makeTransaction } from '../../test/fixtures';

makeTransaction({ item: 'Sushi', category: 'Dinner', total_amount: 60, owed_amount: 20 });
```

`categoryId('Grocery')` throws on a typo, so a renamed category fails loudly
rather than silently matching nothing.

## Store helpers

```ts
import { seedAppStore, resetAppStore, appState, toastState } from '../../test/store-utils';

seedAppStore();                                   // standard household, loading finished
seedAppStore({ transactions: [], isLoading: true });
appState().transactions;
```

`resetAppStore()` runs automatically before every test — as do the fake DB
reseed, the api-cache clear, and the router-mock reset (`test/setup.ts`).
Nothing leaks between tests.

## Rendering

```ts
import { renderScreen, renderWithUser, settle, freezeTime, setViewportWidth } from '../../test/test-utils';

const { user } = await renderScreen(<TransactionsScreen />);  // screens: awaits mount-time fetches
const { user } = renderWithUser(<MonthSelectorBar ... />);    // leaf components
```

- **`renderScreen`** — use for anything in `app/(tabs)`. Every tab kicks off
  background fetches on mount and on focus; this drains them so React does not
  log "not wrapped in act(...)" and assertions do not race the data.
- **`settle()`** — drain pending promises after an interaction that triggers a fetch.
- **`freezeTime()`** — pins the clock *and* installs fake timers. Needed for the
  dashboard greeting, the Add screen's default date, "today" in the calendar,
  and the toast's 3.5s auto-dismiss. Real timers are restored automatically.
- **`setViewportWidth(1280)`** — layout branches on `width >= 1024` (screens) and
  `width >= 768` (sidebar). Say which one you mean.
- **`advanceTimers(ms)`** — advances fake timers inside `act`.

The timezone is pinned to **America/Toronto** in `test/global-setup.js`. The
date helpers build local-noon `Date` objects on purpose, so an unpinned CI box
would shift days.

## Mocks

| Module | Stand-in | Why |
| --- | --- | --- |
| `@supabase/supabase-js` | `test/fake-supabase.ts` | no network, no credentials |
| `expo-router` | `test/mocks/expo-router.tsx` | `router.*` are `jest.fn`s; `useFocusEffect` fires on mount |
| `@expo/vector-icons` | `test/mocks/expo-vector-icons.tsx` | icons render as `data-testid="icon-<name>"` |
| `react-native-safe-area-context` | vendor mock, re-exported as named | screens call `useSafeAreaInsets()` |
| `@react-native-async-storage/async-storage` | vendor jest mock | `add.tsx` persists `lastPaidBy` |

Route params:

```ts
import { mockSearchParams, router } from '../../test/mocks/expo-router';

mockSearchParams({ editId: 'txn-aug-lunch-sam' });
expect(router.replace).toHaveBeenCalledWith('/transactions');
```

Every mock factory in `test/setup.ts` is a bare `require()`. That is required,
not stylistic: the babel pipeline runs nativewind, which rewrites
`React.createElement` into a module-scope helper, and Jest rejects a mock
factory that closes over anything out-of-scope.

## Conventions

- Assert on **behaviour a user can observe** — rendered text, which row is
  expanded, what reached the database — not on implementation details.
- Prefer `getByRole` / `getByText`; reach for `getByTestId` when the target is
  one row among many. `AppPressable` renders `role="button"` and forwards
  `testID`, so both work on any control.
- Check writes against the fake DB (`fakeSupabase.rows('transactions')`), not
  against a spy's arguments — that is what makes a refactor safe.
- Never edit `test/setup.ts`, `jest.config.js`, `test/fake-supabase.ts` or
  `test/fixtures.ts` for one test's convenience; extend them only when several
  tests genuinely need it.
