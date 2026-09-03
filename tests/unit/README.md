# The test suite

799 tests across 31 files. Every one asserts on something a user could observe —
rendered text, which row is expanded, what actually landed in the fake database.
There are no snapshots anywhere in the suite, by choice.

For how the harness itself works — the fake Supabase, the fixtures, the store
helpers, the render helpers, the mock table — read [`tests/harness/README.md`](../harness/README.md)
first. This file is the map of what is covered.

## Running it

```
npm test                  # the whole suite
npm run test:watch        # re-runs on save
npm run test:coverage     # the table quoted below
npm run typecheck         # tsc --noEmit, must also be clean
npx jest --randomize      # shuffles order; the suite must still be all green
npx jest tests/unit/lib   # one directory
npx jest -t "settles the seeded month"   # one test by name
```

The suite is order-independent: `tests/harness/setup.ts` reseeds the fake database,
resets both zustand stores, clears api.ts's module caches and resets the router
mock before every single test. `--randomize` is part of the acceptance bar, not
a curiosity — run it before trusting a green result.

`testTimeout` is 20s, not Jest's 5s default. A screen test mounts a whole tab and
drives it through user-event, which genuinely costs 2-3s; the default left no
headroom and turned healthy tests into timeouts on a busy machine.

## What each file covers

### `__tests__/lib/` — the pure modules

| File | Covers |
| --- | --- |
| `format.test.ts` | `formatCurrency` / `formatMoney` / `formatInt`: grouping, decimals, sign placement, half-cent rounding, and the numeric **strings** Postgres returns for `NUMERIC` columns. |
| `date-utils.test.ts` | `parseLocalDate` and `isTxnInMonth`: why a `YYYY-MM-DD` string must not shift a day, the local-noon anchor, DST transitions in both directions, and the slower date-fns fallback path. |
| `household.test.ts` | `resolveHousehold`: who is `me`, who is the partner, case-insensitivity, and the positional fallback when nobody is named Sam. |
| `settlement.test.ts` | `calculateSettlement`: the three `owed_amount` shapes (null = 50/50, 0 = personal, number = custom), direction of the debt, the all-settled case, non-member payers, string amounts, and float residue rounding. |
| `constants.test.ts` | `getCardMetadata`'s theme resolution — stored `theme_key` first, then the card-name heuristic including the per-owner Avion split — plus integrity checks over `CATEGORY_META`, `QUICK_FILTERS`, `CARD_THEMES` and `USER_CARDS`. |
| `api.test.ts` | The whole api layer against the fake database: month bounds at every month length including leap February, ordering and tie-breaks, `.range` paging, insert/update/delete round-trips, account reordering, and both memoised caches (date bounds at 5 min, merchant suggestions at 10 min) including their expiry and their failure fallbacks. |
| `app-store.test.ts` | The zustand store: cold start, month cache hit/miss/force, the stale-response guard when the user changes month mid-flight, optimistic add/update/delete, merchant-suggestion ranking, and the realtime subscription's idempotence and teardown. |
| `toast-store.test.ts` | Show/hide, the 3.5s auto-dismiss timer, and that a replacement toast gets its own full window instead of inheriting the previous timer. |

### `__tests__/components/`

| File | Covers |
| --- | --- |
| `AppPressable.test.tsx` | Press handling, the disabled state, the two pressed styles, and that it renders `role="button"` and forwards `testID` — which is what every other test in the suite relies on to find controls. |
| `Header.test.tsx` | Title/subtitle, the privacy eye, the default Add Expense action and a caller-supplied replacement. |
| `ToastContainer.test.tsx` | The three toast kinds, their icons and colours, tap-to-dismiss, and the timed dismiss. |
| `CalendarPopover.test.tsx` | The six-week grid, month/year navigation across the year boundary, today vs. selected marking, and the Today/Yesterday presets. |
| `CategoryPickerModal.test.tsx` | Grouped category list, search narrowing, the checked category, and both ways of closing. |
| `CategorySelectorBar.test.tsx` | Quick-filter chips, the All reset, icon tinting, the arrow scroll buttons, and that the click ending a drag is swallowed. |
| `MonthSelectorBar.test.tsx` | Year/month pills, clamping to the household's recorded date bounds, disabled months outside them, props-over-store precedence, and the same drag-swallowing rule. |
| `FilterPopover.test.tsx` | Payer / account / category toggles, the owner grouping, the greying of the partner's cards, search across categories and accounts, and clear-all. |
| `SmartItemInput.test.tsx` | The merchant combobox: opening and dismissal, filtering, full keyboard navigation with wrap-around, mouse selection on `mousedown`, the category badges, the blur grace period, and both `form` and `table` variants. |
| `DeleteConfirmationModal.test.tsx` | Visibility, the item summary card, confirm/cancel/backdrop, and that both buttons are inert while a delete is in flight. |
| `CreditCardMockup.test.tsx` | Each card face's branding, the cash face, cardholder-name resolution, and graceful handling of an unknown or missing theme. |
| `BalanceChart.test.tsx` | The derived series rather than the bezier string: point count per timeframe, hover headline, returns mode, privacy masking, and the placeholder baseline for a zero or negative balance. |
| `SpendingAnalyticsChart.test.tsx` | The month total, the donut arcs, and all three views (categories / budgets / user split) including the empty-month arithmetic and the navigation each badge performs. |
| `MultiMonthComparisonChart.test.tsx` | The six-month buckets, month-over-month and vs-average comparisons, the per-category view, the loading and error states, and that changing month really refetches. |
| `widgets.test.tsx` | `RecentTransactionsWidget` (ordering, the ten-row cap, id resolution, empty and failed states), `TopPayeesWidget` (merchant aggregation and the top-five ranking), and `SettlementTimeline` (who pays whom, the settled state, the settle-up button). |
| `chrome.test.tsx` | `Sidebar` (destinations, active marker, collapse), `UserAvatar`, `TabulateLogo`, `PromoCards` and `RecentPayeesWidget`. |

### `__tests__/screens/`

| File | Covers |
| --- | --- |
| `layouts.test.tsx` | The entry redirect, the root layout's cold-start load and document title, the sidebar breakpoint, the mounted toast host, and the tab bar's declared screen list. |
| `dashboard.test.tsx` | The time-of-day greeting at each Toronto boundary, the settlement card, month switching re-deriving every total, the category ranking including year-to-date averaging, and the realtime subscription's lifecycle. |
| `transactions.test.tsx` | The filter/sort/group pipeline (search over item **and** category name, quick chips, sidebar filters, four sort modes), the expandable detail row, delete with confirmation and its failure path, and every deep-link parameter. |
| `tabular.test.tsx` | The spreadsheet grid: per-column filters, global search, three-state column sorting, the pinned new row, running totals, inline editing (deferred commit for text, instant save for pickers), add-row and delete-row, plus the extracted row-filter and split-shape helpers. |
| `add.test.tsx` | Defaults, amount-field sanitising, payer/account coupling, every validation refusal, all three split shapes written to the database, the edit flow (including fetching an expense from outside the loaded month), and the guards that stop a background refresh clobbering what the user typed. |
| `wallet.test.tsx` | Per-cardholder tabs, the stack order and its tie-break, tapping a card to the front, persisting the new `sort_order`, and keeping the reordered stack on screen when the write fails. |

### `__tests__/harness.smoke.test.tsx`

Five tests that check the harness itself rather than the app: pure library code
runs, the api layer reaches the fake Supabase, a write round-trips, a component
renders to real DOM, and the timezone is pinned. It overlaps the real suites by
design — when it goes red, the problem is the harness, and every other failure
that run is a symptom.

## Coverage

```
All files      91.64 % stmts   85.17 % branch   89.35 % funcs   92.73 % lines
```

`src/lib` is 95.41 %, `src/components` 96.40 %, `app/(tabs)` 86.67 %.
`src/lib/types.ts` reports 0 % and always will — it is type declarations only.

## Deliberately not covered

- **Wallet's card management** (`app/(tabs)/wallet.tsx`, 67.8 % — the weakest
  meaningful file). Adding a card, removing a card, and edit mode are untested,
  as is the drag-to-reorder gesture: only the tap-to-front path is exercised,
  because the drag measures a pointer gesture in pixels against a 62px slot
  height and jsdom reports every layout as zero-sized.
- **The tab bar's runtime behaviour** (`app/(tabs)/_layout.tsx`, 76.9 %). The
  expo-router mock renders `Tabs.Screen` as null and ignores `screenOptions`, so
  the declared tab list can be asserted but the `tabPress` listener that clears a
  stale `editId`, and the desktop rule that hides the bar, cannot be.
- **`SettlementTimeline`'s Rules / Pause / overflow buttons** (77.8 %). They only
  raise a placeholder toast; there is no behaviour behind them yet.
- **The store's `refreshCategories` / `refreshBudgets` / `refreshSummary`**
  (`src/lib/app-store.ts`). Nothing in the app calls them yet.
- **Layout geometry.** jsdom does no layout, so anything measured — element
  widths, scroll positions, chart pixel coordinates — is asserted through the
  values the component derives, never through the rendered geometry. Chart tests
  assert the series and the labels, not the `d` attribute.
- **Animations.** Reanimated and every CSS transition are inert here; a test
  asserts the end state, not the tween.
- **Native platform branches.** The suite runs `jest-expo/web`, so
  `Platform.OS !== 'web'` paths are unreachable by construction.
- **Real Supabase, auth and the network.** `@supabase/supabase-js` is faked for
  the whole suite. There is no credential and no household data anywhere in it.
