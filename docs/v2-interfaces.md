# ExpenseTrack v2 — shared interfaces (fixed before parallel build)

All examples below use fabricated values. Personal data never goes into code, tests or docs.

`index.html` holds the core and the existing pages. New v2 code lives in `js/books.js`, `js/home.js`,
`js/statements.js` and `js/extras.js`, loaded with plain `<script src>` after the core script in that
order. There is still no build step.

## 1. `books.json` (schema `et-books/1`)

Built by the wealth snapshot builder in the Accurate Desktop DB project, next to `wealth-snapshot.json`
(`%USERPROFILE%\accurate-desktop-db\exports\<BOOK>\wealth\books.json`). Inputs from the SAME dated
export folder: the Business Reports xlsx (authoritative balances) and `detail-<prefix>-ledger.json`
(GL lines + chart of accounts).

```json
{
  "schema": "et-books/1",
  "generatedAt": "2026-11-03T21:30:00",
  "source": {"book": "DEMO", "exportedOn": "2026-11-03", "glAsOf": "2026-10-31", "balancesAsOf": "2026-08"},
  "currency": "IDR",
  "accounts": [
    {"id": "1100.01", "name": "Bank A ••1234", "type": "Cash & Bank", "kind": "asset",
     "parent": "1100", "isParent": false, "suspended": false, "order": 12, "ccy": "IDR"}
  ],
  "vouchers": [
    {"key": "GL|JV|1234", "date": "2026-10-31", "number": "JV-2026-0012", "source": "GL", "type": "JV",
     "description": "Month-end", "lines": [
       {"account": "1100.01", "amount": 1500000, "description": "..."},
       {"account": "4100", "amount": -1500000, "description": "..."}]}
  ],
  "months": ["2023-12", "...", "2026-10"],
  "balances": {"2026-10": {"1100.01": 1500000}},
  "activity": {"2026-10": {"1100.01": 1500000, "4100": -1500000}},
  "checks": [],
  "tie": {"monthsChecked": 33, "maxDiff": 0}
}
```

Rules:
- `kind` ∈ asset | liability | equity | income | expense, from Accurate's account type.
- Amounts are whole rupiah (rounded), **debit positive, credit negative**, everywhere.
- `balances[month][code]` = cumulative balance from all GL lines through that month-end, for
  every non-parent account (no year-end closing applied). Zero balances omitted.
- `activity[month][code]` = that month's net movement. Zero omitted.
- Parent accounts carry no lines; the app rolls children up via `parent` (`null` on a top-level account).
- `vouchers` sorted by date then key; `key` = `source|type|source_id` and must be unique (builder
  test). `number` = Accurate voucher/document number (new column appended at the END of
  detail_export's GL `entry` rows, so other readers are unaffected); `""` when unknown.
- `name` goes through `mask_name` and id_guard exactly like the snapshot.
- Tie: for every month in both sources, each balance-sheet account's GL balance must equal the
  xlsx balance within 1.5; any miss is a line in `checks` AND makes the builder exit non-zero
  unless `--allow-untied` is given.
- `balancesAsOf` = last month of the xlsx; `glAsOf` = newest GL line date.

What the app accepts (`validBooks`): `schema === 'et-books/1'`, a parseable `generatedAt`, a
`source` object, and `accounts`, `vouchers`, `months` arrays plus a `balances` object.

## 2. Cash file additions (schema stays `et-cash/1`, fields added only)

`statements[]` gain (null when not on the statement):
- `periodStart` — now also for cards;
- `dueDate` — "YYYY-MM-DD", cards;
- `minPayment` — rupiah, cards;
- `notes` — already in the file, now kept by the app;
- `receivedAt` — "YYYY-MM-DD", the day the statement arrived (added 2026-11-04; the statement
  calendar learns each account's arrival lag from it).

Line ids (`txns[].id`) are stable content ids since 2026-11-04 (`t-` + 12 hex), and every statement
carries `id` = `account|statement_date`. A line whose id changed between two files but whose
account, date, amount and description are equal is the same line: the app moves the owner's
decisions on it (`stmtFix`, `cashTypeOverrides`, the `stmt:<id>` row's edits) to the new id
(`ledgerCashIdRemap` / `ledgerRemapCashRefs`, docs/v3-ledger.md §3).

The app's `applyCash` keeps, per statement in `STATE.cash.statements[]`:
`id, account, date, periodStart, dueDate, minPayment, receivedAt, opening, closing, tieOk, notes`, and `kind`
per account. `id` is the file's own `id` when present, otherwise `account + '|' + date` (this is
the `stmtId` used in §3). `periodStart`, `dueDate`, `minPayment` and `receivedAt` are `null` when missing;
`notes` is always an array (`[]` when missing, each note cut to 200 characters). Older files
without these fields still load.

Note: the app only replaces its cash data with a file whose `generatedAt` is newer, so a Drive copy
imported by an older app version gains the new fields only when the next (newer) cash file arrives.

## 3. App state (Drive appData main file unless noted)

| Key | Owner | Shape |
|---|---|---|
| books (separate appData file `books.json`, IndexedDB cache `et-books`) | F1 loader, read by A/B/D | §1 as imported. Read it with `BOOKS()`; never copy it into `STATE` or localStorage |
| `STATE.booksMeta` | F1 | `{importedAt, from: 'file'\|'folder', generatedAt}` |
| `STATE.stmtFix` | C | Only the owner's decisions; matches themselves are recomputed every run (§6). `{match: {[emailTxKey]: {stmtId, line, amount, off: true, at}}` (an undone fix: the alert keeps its own amount and stays paired with cash line `line`), `added: {[cashTxnId]: {stmtId, excluded: true, at}}` (a statement-only line removed from spending), `review: {[emailTxKey]: {decision: 'exclude'\|'keep', at}}`, `manual: {[statementAccountId]: {on: true, at}}` (statements the owner downloads by hand), `whenUsed: {[statementAccountId]: {on: true, at}}` (accounts that only send a statement in months they were used; merged per account like `manual`, a removal is a dated tombstone)}; Checks adds `sort`, `sortPayer` (round 2) and `pair: {[cashTxnId]: {key: emailTxKey, at}}` (a line matched by hand, round 3; §4 Checks). "Apply again" / "undo" write a dated tombstone `{deleted: true, at}`. `emailTxKey` = the transaction `id` (the key used by catOverrides, txEdits, hiddenIds) |
| `STATE.cardMap` | C | `{[emailBank]: statementAccountId \| ''}` — which statement account a bank's email alerts are checked against. Needed when a bank has several cards (or to link a bank whose name doesn't match); `''` = not linked. Unset = automatic by name |
| `STATE.budgets` | D | `{[category]: {monthly: number, since: 'YYYY-MM', at}}` |
| `STATE.goals` | D | `[{id, name, kind: 'networth'\|'liquid'\|'saving'\|'account', target, by: 'YYYY-MM', accounts?: [code], since: 'YYYY-MM', at}]`. `since` = the month the goal was created; set once and kept on every edit (`at` changes on every edit, so it can't date the goal). A `saving` goal counts net-worth change from the end of the month before `since`. Older goals without `since` fall back to `at`'s month |
| `STATE.cfLeaveOut` | Cash flow (`js/cashflow.js`, 2026-12-14) | `{ids: [account codes], at}`: the accounts the owner ticked on 2026-12-14 to leave out of the everyday cash flow (big one-off costs). Since 2026-12-15 not used by the tab; kept for the separate cash flows planned next. Private: only in the state, never in code |
| `STATE.cfCurrent` | Cash flow (`js/cashflow.js`, 2026-12-15) | `{add: [account codes], drop: [account codes], at}`: the owner's changes to the accounts the app counts as current assets (counted = found ∪ add − drop). Private: only in the state, never in code |
| `STATE.sptFiled` | SPT pack, Last filed SPT (`js/sptfiled.js`, 2026-12-21) | `{[tax year 'YYYY']: {rows: [{id, kode, desc, number, holder, inst, location, acqYear, value (filed amount, whole rupiah), market (value now in the SPT or null), account (book account code or ''), note, bookRef? (a code from the import that is not an account)}], at, file?}}`: the asset list (harta) of the tax return the owner filed. Import from Excel (`spt-filed-<year>.xlsx`, sheets About + Filed SPT) or edit on the page; removing a year writes `{deleted: true, at}`. Private: only in the state, never in code |
| `STATE.sptTicks` | SPT ticks per tax year (core; SPT vs Real, `js/sptreal.js`, 2026-12-23) | `{[year of the next return]: {[account code]: {was (bool), at}}}`. `STATE.declared` always holds the next return's ticks; before one changes, `keepSptTick(id)` stores what it was, once per year. `isReported(id, year)` reads an earlier year from the first later record, else `declared`. `latestFiledSpt()` / `nextSptYear()` give the years. Merged per year and account, newer `at` wins; when only one device has the latest filed list, that return keeps that device's ticks. Codes follow a re-code. |
| `STATE.calsIn` | Reported CALS two-column calculation (`js/cals.js`, 2026-12-21) | `{[tax year 'YYYY']: {sptIncome, otherRep, otherReal, titipan, bhMonth, at}}` (whole rupiah or null): Pendapatan as declared in the SPT, Biaya Hidup per month for the Expected assets view (2026-12-22), Other income per column, Titipan uang (money held for someone else; typed in the Reported column, used in both). `sptHibah` may remain in older records but is no longer used: since 2026-12-22 Hibah comes from the Hibah accounts in both columns. Saving one field rewrites that year with a new `at`. Private: only in the state, never in code |
| `STATE.calsBH` | Reported CALS (`js/cals.js`) | `{[year 'YYYY']: {amount: whole rupiah, at}}`: the owner's Biaya Hidup (living costs) per calendar year, typed on the Reported CALS page. Clearing a year writes the tombstone `{deleted: true, at}`. Private: only in the state (Drive appData), never in code |

Defaults (`defaultState()`): `booksMeta: null, stmtFix: {}, cardMap: {}, budgets: {}, goals: [], calsBH: {}, cfLeaveOut: {ids: [], at: ''}, cfCurrent: {add: [], drop: [], at: ''}, sptFiled: {}, sptTicks: {}, calsIn: {}`.
Create `stmtFix.match` / `.added` / `.review` on first write.

Merge rule for new keys (`mergeStates`, when two devices saved at once):
- Every entry carries `at` (ISO time of the edit). Per entry, the newer `at` wins; on a tie, or
  when neither side has `at`, this device wins. An entry with `at` beats one without.
- `stmtFix`: applied per sub-map (`match`, `added`, `review`, and any other sub-map), per key.
- `cardMap`: per bank. Values are plain ids without `at`, so this device's choice wins per bank
  (same as `monthEndCfg.stmtMap`).
- `calsBH`: per year (`newerByKey`, like `budgets`). Kept, no longer shown since 2026-12-21.
- `calsIn`: per tax year (`newerByKey`): the newer `at` wins that year's five figures.
- `sptFiled`: per tax year (`newerByKey`): the side with the newer `at` wins that year's whole list.
- `cfLeaveOut`, `cfCurrent`: one setting each; the side with the newer `at` wins whole (a tie keeps this device's).
- `budgets`: per category. `goals`: per `id`, this device's order first, then goals only the
  other device has.
- Removing something: write a dated tombstone instead of deleting the key — `{deleted: true, at}`
  for a budget or stmtFix entry, `{id, deleted: true, at}` for a goal — so the removal beats the
  other device's older copy. Readers skip `deleted` entries.
- `booksMeta`: the one with the newer `generatedAt` wins.
- After any change call `scheduleDriveSave()`.

## 4. Page registry (F1 builds, A–D use)

```js
registerPage({key, label, short?, icon, group, order, render, afterRender?, needs?, badge?})  // → true, or false if refused
// group ∈ 'top' | 'wealth' | 'books' | 'plan'; needs ∈ 'wealth' | 'books' | 'cash'; badge: () => number
registerHook(name, fn)
runHooks(name, ...args)        // → array of every hook's non-null result
registerIcon(name, svgInner)   // add a Lucide icon to the sprite so ic(name) works
```

Pages:
- `key`: lowercase `[a-z][a-z0-9_-]*`, unique; registering the same key again replaces the page.
  Built-in keys (`overview, spending, cards, networth, cash, accounts, income, close, settings,
  more`) are refused. `label` becomes the top-bar and document title.
- `render(page)` returns the page HTML (inserted into `#root`); `afterRender(page)` runs on the next
  animation frame for charts. Store Chart.js instances in `CHARTS[id]` so `destroyCharts()` frees
  them on the next render. A page whose `render` throws shows an error card; the rest of the app
  keeps working. Re-render with `renderAll()`.
- Defaults: `icon: 'circle-ellipsis'`, `order: 100`. The sprite has only the icons already used by
  the app; add others with `registerIcon` (Lucide path markup, 24×24 view box).
- Menu placement: groups render in the order top, Wealth, Books, Plan; the Books and Plan headings
  only appear once a page is registered in them. Within a group, pages sort by `order`
  (built-ins: Spending 10 — key `overview`; the old key `spending` is an alias that opens it on
  its Insights view, and stays reserved —, Credit cards 30; Net worth 10, Cash movements 20, Income 30, Accounts 40, Month-end 50). A `top` page with
  `order` below 10 comes first: Home is `order: 5`; Checks (js/checks.js) is `order: 40`. The
  resulting menu is Home · Spending · Credit cards · Checks · Wealth (Net worth, Cash movements, Income, Investment returns 35,
  Accounts, Month-end, SPT 60) · Books (Chart of accounts, Entries, Financial statements, Trial
  balance, Periods, Audit trail) · Plan (Budgets, Goals); Settings sits in the sidebar footer.
- Tabbed pages (2026-12-14, UX §11.10g), core `PAGE_TABS = {bs: ['bs','pl','cals','cf'], journals:
  ['journals','ledger'], sptreal: ['sptreal','spt']}` (SPT: SPT vs Real · SPT pack, 2026-12-23), `PAGE_VIEW` (open tab per page, session) and `pageView(page)`,
  `tabPageOf(tabKey)`. `tabAlias()` maps a tab key to its page when the page is registered;
  `setTab(tabKey)` opens the page on that tab (and switches tab when already on the page). Only the
  page keys are registered (`journals` = Entries, `bs` = Financial statements); `pl`, `cals`, `cf`,
  `ledger` are tab keys, not pages.
- Landing page: `defaultTab()` = `home` when js/home.js registered it, else `overview`. The app
  starts on it and every sign-in (`onSignedIn`) returns to it.
- Phone bottom bar: exactly the keys in `BOTTOM_KEYS` = `home, overview, cards, networth`, shown
  with their `short` labels (Home · Spending · Cards · Net worth), then More. A key whose page isn't
  registered is skipped. Every other page, the Spending category page included, is listed on the
  More page in group order.
- `badge` (optional, round 2): `() => number`, the page's open items. `buildNav` (sidebar) and
  `renderMore` (the More list) call it on every render and draw a small count (`.nav-count`,
  UX §3.2) when it is above 0; at 0, or when it throws or returns no number, nothing is drawn.
  Keep it cheap. The item's tooltip and accessible name become "Label, n open". Only Checks has
  one today (statement lines to sort + alerts to check).
- `needs`: a `wealth` or `cash` page (outside groups `top`/`books`) stays out of the menu until
  that data exists. `books` pages and `top` pages always show and render their own empty state.
  Rendering a page with `needs: 'books'` or key `home` starts the lazy books load once someone is
  signed in (`USER_EMAIL` set); Home also renders behind the sign-in screen and must not load then.
- Chart draws: `renderAll()` numbers every render. Each page's chart draw (the built-in pages'
  draws and a registered page's `afterRender`) runs on the next animation frame only if no newer
  render started since, and calls `destroyCharts()` first. Two `renderAll()` calls in one frame
  therefore draw each chart once ("Canvas is already in use" can't happen).

Keys: `home` (B), `coa`, `journals`, `ledger`, `bs`, `pl`, `tb` (A), `budgets`, `goals`,
`invest`, `spt` (D), `cals` (js/cals.js, §7), `checks` (round 2, js/checks.js, loaded right after js/statements.js). C adds
no page itself: it extends built-in pages through hooks and computes what the Checks page draws.

**Checks (round 2, UX §11.14).** The page is `js/checks.js`; the logic is in `js/statements.js`:

- `STATE.stmtFix.sort` `{lineId: {as: 'spend' | 'ignore' | 'own', at}}` and `STATE.stmtFix.sortPayer`
  `{payerKey: {as: 'ignore' | 'own', at}}` (payer key = `cashPayerKey(line)`). Dated entries written
  through the module's `put`; a removal is a dated `{deleted: true}`. They merge like every other
  `stmtFix` sub-map (per key, the newer `at` wins; `mergeStates` walks every sub-map it finds).
  `as: 'spend'` is an input of `reconcile` (`o.fix.sort`): the line is pushed into `R.added` with
  `manual: true` and becomes the Spending row `stmt:<lineId>`. `as: 'own'` only records that the
  "Between my accounts" tag (`STATE.cashTypeOverrides[lineId]` / `STATE.cashPayerRules[payerKey]`
  = `'own-transfer'`, the Cash movements mechanism) was set from this page.
- `ETStatements.sortCandidates()` → the statement lines nothing accounts for, newest first;
  `checkCounts()` → `{lines, alerts, open}`; `sortLine(id, as)`, `sortLines(ids, as)` (one Undo;
  `'spend'` only for a line `reconcile` would count as a charge), `unsortLine(id)`,
  `sortPayer(lineId, as)`, `unsortPayer(lineId)`, `payerCount(lineId)`.
- **Checks start date (2026-11-18).** `STATE.stmtFix.cfg.from` `{date: 'YYYY-MM-DD', at}` (a
  tombstone clears it; merged like every `stmtFix` entry). `ETStatements.checkFrom()` → the date or
  `''`; `setCheckFrom(date | '')` (one Undo; refuses anything but `YYYY-MM-DD`). The later of it and
  `HISTORY_START` bounds `sortState`, `checksModel`, `matchState` and `checkCounts`, and the
  `txnBadges` "Check" chip is dropped before it. `reconcile` ignores it: matching, statement
  additions and spending totals are the same with or without a start date.
- **Accurate match files (2026-12-10).** `STATE.accurateMatch[key]` `{sig, asOf, file, lines, at}`, or a
  dated `{deleted: true, at}` after Undo all; merged per key (`newerByKey`). Written only by Ask
  Claude's `make_accurate_import` when its file is downloaded. `sig` is the journal's `contentSig`
  in book codes (`asOf#code:amount,…`); `mergeBooks` uses it to mark the journal as the owner's
  match when it comes back from Accurate (docs/v4-books.md §9).
- **Accounts to check (2026-12-10).** `STATE.stmtFix.cfg.accounts` `{ids: [statement account ids], at}`
  (a tombstone means every account; merged like every `stmtFix` entry; the ids come from the
  statement file and are never in the code). `ETStatements.checkAccounts()` → every rupiah statement
  account `{id, label, kind, on}`, banks first; `checkAccountsSet()` → whether a choice is stored;
  `setCheckAccounts(ids)` (one Undo; unknown ids are dropped; none or every account stores the
  tombstone, so a new account shows up by itself). An unticked account leaves `sortState` (through
  `sortAccounts`), `checksModel`, `checkCounts`, `matchState`/`itemOf` (Match…) and the `txnBadges`
  "Check" chip. `reconcile` ignores it, like the start date.
- `ETStatements.ai` (for Ask Claude, docs/v5-assistant.md §4): `line(id)` → `{id, date, amount, desc,
  account, accountLabel, card, checked, before, open, charge, moneyIn, sorted, matched, added}`;
  `alert(key)` → `{key, account, accountLabel, checked, before, decision, date, desc, amount}`;
  `candidates(kind, id)` = `matchCandidates(kind, id, {all: true})`; `get(sub, key)`, `put(sub, key,
  val)` → its `at`, `reset(sub, key, prev)`: the page's writes to `stmtFix` with no toast and no render.
- `ETStatements.checksModel()` → `{ambiguous, accounts: [{id, label, kind, open, periods: [{id, real,
  start, end, closed, label, status, diffs, linked, open, rows, out, in}]}]}`, rebuilt on every
  render. A period is a statement period, or a calendar month (`<account>|month:YYYY-MM`) for lines
  outside every statement. A row is `{kind: 'line' | 'alert' | 'income' | 'manual', id, key, date, desc, sub,
  stmt, app, as, tone, open, acts, flow}`: `stmt` / `app` are signed rupiah or null, `as` the plain
  label of what holds it in the app, `acts` the actions the page draws. `out` / `in` are
  `{stmt, app, diff}`; for a statement checked against alerts `out.stmt` / `out.app` equal
  `R.stmts[id].charges` / `.after`.
- `openIncome(null, {date, amount, payer, account, stmtLine})` opens the Income form filled in from a
  statement line; the saved receipt keeps `stmtLine`, which `incLinks()` honours before its
  automatic rule (same account and amount within 3 days). `ledgerRemapCashRefs` moves `stmtFix.sort`
  and `stmtFix.pair` keys, income `stmtLine` and `stmtMatch.prev.stmtLine` when a line's id changes
  in a new statement file.
- **Match by hand (round 3, UX §11.14 "Match…").** `STATE.stmtFix.pair` `{lineId: {key, at}}`
  (`key` = the transaction id of an e-mail alert or of a spending entry typed in with Add
  transaction, `manual: true`); Unmatch writes a dated `{deleted: true, at}`. It merges like every
  `stmtFix` sub-map and `ledgerRemapCashRefs` moves its keys when a line's id changes (the value
  needs no move). `reconcile` reads it as `o.fix.pair` **before** any automatic matching: each live
  pair, in order of `at` (then line id), becomes an ordinary `R.matches` entry with `manual: true`
  (`amount` = the statement's, `orig` = the entry's, `off` from `fix.match[key]` when it names
  that line), whatever the date gap or amount difference, and neither side is matched again, added
  (`fix.sort` `'spend'` on the line is superseded, not deleted) or reviewed. A pair is ignored, and
  kept in the state, when its line (money out, rupiah, inside the sync period, on a known account)
  or its transaction is gone, deleted (`o.hidden`, the hidden ids), or already used by an earlier
  pair. A typed-in entry is matchable only this way; the transform runs a matched one as a copy
  (`STATE.manualTxns` is never changed). Money in: the income entry gets the line as its explicit
  `stmtLine` (`incLinks()` honours it first) plus `stmtMatch: {at, prev: {stmtLine, unlinked}}`;
  Unmatch puts `prev` back. Undo of Matched / Unmatched restores the previous entries (with a new
  `at`).
  - `ETStatements.matchCandidates(kind, id, {all, q})` → `{item, list, more, title}` or null (the
    item is gone or already accounted for). `kind` ∈ `'line' | 'alert' | 'manual' | 'income'`.
    A candidate is `{kind, id, date, desc, sub, amount (signed), dAmt, dDays}` (candidate − item),
    within 10 days of the item (`all`: also the rest of the item's statement period, or calendar
    month), closest amount first, then closest date; `more` = how many `all` would add; `q`
    filters by text and amount.
  - `matchWith(kind, id, candKind, candId)` (what the sheet calls; refuses a pair that is not a
    current candidate), `pairLine(lineId, key)`, `unpair(lineId)`, `matchIncome(lineId, incomeId)`,
    `unmatchIncome(incomeId)`; each toasts with Undo.
  - `checksModel()` rows: a hand match has `byHand: true`, its label ends " · matched by you" and
    `acts` starts with `'unmatch'` (`'unmatchIncome'` for income); open lines, added lines, open or
    kept alerts and unlinked income carry `'match'`; a new row kind `'manual'` (a typed-in entry
    whose bank links to the account, not matched; never open, `flow: null`).
- `ETStatements.openCheck(key?)` → `ETChecks.focus(key)`: opens Checks at that alert's account and
  period and marks its row (no key: the newest undecided alert). Without the Checks page it opens
  Credit cards › History, where the `cardsHistory` hook then still draws the review and statement
  lists.

Hooks (results are HTML strings inserted as-is: escape data with `escH()`):

| Hook | Called from | Return |
|---|---|---|
| `txnBadges(tx)` | every transaction row on Spending (web table and phone list) | HTML appended to the row's sub-line. Return a chip only when the row needs the owner (UX §8.4): the built-in hooks return "Check" (alert missing from a closed statement, undecided) and "Draft" (its journal is a draft), nothing else |
| `cardsHistory(cards)` | Credit cards › History, once per render; `cards` = the selected card states (`{key, label, ...}`) | HTML appended below the paid-through history (e.g. a statements section) |
| `accountsExtraCol(acc)` | each account row on Accounts | HTML appended to the account's sub-line under its name |
| `homeComingUp()` | Home (B calls `runHooks('homeComingUp')`) | items `{date, kind: 'statement'\|'due'\|'missing'\|'manual', account, label, amount?}` |
| `beforeRender()` | the first line of every `renderAll()`, before the menu and the page are drawn | nothing (return value ignored). For a module that keeps derived data up to date (C re-runs its reconcile here when the cash file, `stmtFix`, `cardMap`, re-tags or the day changed). Must not call `renderAll()` |

`runHooks` spreads an array result into the list, skips `null`/`undefined`, and logs and skips a
hook that throws. With no hooks registered the built-in pages render exactly as before.

Transforms (added by C):

```js
registerTransform(name, fn, unapply?)  // fn(list) → new list; unapply(rowCopy) → the row before fn, or null for a row fn added
runTransforms(name, list)              // → the list after every transform; one that throws or returns a non-array is logged and skipped
untransformed(name, list)              // → copies of the rows with every unapply run, newest transform first; dropped rows left out
```

`load()` runs `ALL_TRANSACTIONS = runTransforms('transactions', ALL_TRANSACTIONS)` in both of its
paths (cache and Gmail), right after the core rules (`applySplits`) and before the
`ALL_TRANSACTIONS_RAW` snapshot, the hidden filter, manual entries and every total. So whatever a
transform changes is seen by Spending (both views) and Credit cards alike. With no transform
registered the list is unchanged.

The cache never holds a transform's changes. The Gmail path calls `saveCache` before
`runTransforms`, and `saveCache(list)` always stores `untransformed('transactions', list)`, so the
later saves after an edit (which pass the live, transformed `ALL_TRANSACTIONS_RAW`) are stripped
too. A module that fails to load, or whose transform stops running, therefore leaves the plain
email rows behind: no corrected amounts, no added rows. A transform may still change the live rows
in place (C does, so the owner's edits on a corrected row keep working); one that re-runs on the
live list must strip its own previous changes first (C's `strip` = `unapply` on every row).

Billing reminders: Maybank "billing" e-mails (`type: 'billing'`, `dueDate` as printed, no amount)
never enter `ALL_TRANSACTIONS` / `ALL_TRANSACTIONS_RAW`, so they are in no total. The core keeps
them in the global `BILLING` (an array of rows `{id, type: 'billing', bank, dueDate, msgDate, …}`),
filled by both load paths, merged by id on an incremental sync and stored with the cache
(`STATE.txns` holds them next to the email rows; `load()` splits them out again). Modules read
`BILLING`, never write it.

Cross-page navigation helpers (A provides on `window`; others call them):
- `openLedger(code, fromDate?, toDate?)` — the General ledger for one account (dates `YYYY-MM-DD`).
- `openJournals({from?, to?, kind?})` — Journals for a date range (either end optional); `kind`
  `'income'` or `'expense'` keeps the vouchers that touch such an account. Other filters clear.

Books loader (index.html):
- `BOOKS()` → the imported §1 data or `null`. `booksStatus()` → `'idle' | 'loading' | 'ready' |
  'none' | 'error'`.
- `ensureBooks()` → Promise of the data. Loads once per sign-in: the IndexedDB cache first (only
  if it belongs to the signed-in account), then Drive's `books.json` when signed in. Re-renders the
  current page when it is a books page. Safe to call on every render. `reloadBooks()` retries Drive
  (for a Retry button).
- `applyBooks(data, from, quiet)` → Promise<boolean>. Validates, keeps the newer `generatedAt`,
  writes the IndexedDB cache, sets `STATE.booksMeta` and saves `books.json` to Drive with
  compare-and-swap (a newer copy saved by another device is adopted instead of overwritten). The
  Settings Import button (`applyImported`) and the snapshot folder (`readBooksFromHandle`) both use
  it. IndexedDB failing (private window, blocked storage) only means no cache.

Module rules: wrap each `js/*.js` file in a function so its helpers stay private; put only
deliberate cross-module helpers (e.g. `openLedger`) on `window`. Core helpers (`$`, `ic`, `escH`,
`fmtIDR`, `pageHead`, `cardHead`, `emptyHTML`, `toast`, `openSheet`, `STATE`, `scheduleDriveSave`,
`renderAll`, `setTab`) are globals from index.html.

## 5. Fixtures (fabricated, F1 creates)

`tests/fixtures/books-demo.json` (≥ 30 accounts across all kinds incl. one USD account, parents,
≥ 18 months, ≥ 200 vouchers, balances that tie), and `tests/fixtures/cash-demo-v2.json` (cards with
dueDate/minPayment/periodStart, ≥ 2 cards on one bank). Existing fixtures stay.

Both are written by `tests/fixtures/make_v2_fixtures.py` (deterministic; re-run it after changing
it). As built: books-demo has 41 accounts (10 parents), 23 months (2024-12 to 2026-10), 340
vouchers, a USD bank account and one suspended account. cash-demo-v2 has one bank account and three
cards, two of them on the same bank (`Bank-Alpha-CC`), with three card cycles each; every
statement ties with the pipeline's rule (below). `tests/test_foundation.py` checks all of it.

**Card sign (one rule everywhere).** The Bank Statements pipeline ties a bank account as
opening + transactions = closing and a card as opening − transactions = closing (charges are
negative lines, payments and refunds positive). So a card's closing is what is owed when positive
and in credit ("CR") when negative. Every reader of a card closing uses the core helpers
`cardOwed(closing)` = max(0, closing) and `cardCredit(closing)` = max(0, −closing): Cash movements
("Owed" / "In credit"), the statement calendar's due amount (`owedOf`) and Home's next card due. The
fixture follows the same rule.

## 6. Statements module (C, `js/statements.js`)

**Linking.** Email bank → statement account: `STATE.cardMap[bank]` when set, otherwise automatic —
same bank name and kind (`Maybank`, `OCBC CC`, any `… CC` → card; `BCA`, `OCBC` → bank account),
rupiah accounts only, account id prefix before `:` minus `-CC`/`-account` (e.g. `Maybank-CC:••1234`
↔ `Maybank`). Several candidates → not linked until the owner picks one (Credit cards › History ›
Statement links).

**Matching** (per linked account, recomputed on every load and whenever the cash file, `stmtFix`,
`cardMap`, cash re-tags or the day change — checked in the `beforeRender` hook):
- alerts: `type === 'transaction'`, not manual, rupiah amount > 0 (gross of splits) or a foreign
  currency alert; card accounts skip `category === 'Transfer'`;
- statement lines: money out, IDR, inside a statement period, on or after `HISTORY_START`;
- IDR: equal rupiah. FX alert: rupiah estimate within 3% of the line, or (no estimate) the foreign
  amount appears in the line text;
- dates within ±3 days; one-to-one, greedy by date gap, then amount gap, then ids (deterministic).

**Outcomes** (on the transaction objects, original kept in `tx.stmt`):
- matched → `amount` := statement rupiah (`tx.stmt = {kind:'match', line, stmtId, account, stmtAmount, orig, set}`; split rows keep their share);
- statement-only, closed statement, `cashMeta(cashType(line)).g === 'out'` and not a refund →
  added row `{id: 'stmt:' + cashTxnId, stmtAdded: true, bank, category: categorize(desc)
  ('Transfer' for transfer-out), …}`; the owner's category/note/edit/split rules apply to it by id;
- alert not on a closed statement (alert date ≥ the account's first period start and ≤ the newest
  closed statement date − 3 days) → review (`tx.stmt.kind = 'review'`); Exclude sets `amount` to 0
  (original kept), Keep leaves it.

`window.ETStatements` exposes `reconcile, strip, unapply, apply, calendar, cycleDay, expectedNext,
comingUp, last(), refresh` (read-only use) and the UI actions. It registers `unapply` with its
transform (§4), so the cache holds the alerts as parsed and every load re-derives the corrections
from `STATE.cash` and `STATE.stmtFix`.

**Calendar** (every statement account): cycle day = lower median of statement days, a statement on
a month's last day counting as 31; expected next = the month after the last statement, day clamped
to the month's length (`row.expected`, the statement DATE).

**Expected arrival** (2026-11-04). A statement is dated at its period end but reaches the owner
later, so what the owner sees is the arrival, not the date. Statements may carry `receivedAt`
("YYYY-MM-DD" or null; the Bank Statements pipeline adds it, older files lack it). Per account:
lag = median(`receivedAt` − statement date) over the statements that have it (0–45 days; `arrival.learned = true`,
`arrival.n` = how many), else a default by kind from one constant `LAG_DEFAULT` in `statements.js`:
bank account whose cycle day is a month end → 7 days, card → 1, anything else → 3. Window = earliest–latest
of (that month's cycle day + each of the last 6 periods' own lag) for the expected statement; the
expected statement date + lag is always inside it. `row.arrival = {from, to, lag, learned, n, fixed}`
(`fixed` = a single date); `row.nextText` is the wording every place uses after "Next": `~5 Nov`,
`~5–8 Nov`, `early Dec · you download this from the bank’s app` (manual) or `~2 Dec, only if the
card was used` (when used); `row.reason` explains it (learned from n statements / default lag).
`late` only when today > `arrival.to` + 3 (`LATE_GRACE`); `daysLate` = days past `arrival.to`.
The `ETStatements` API exposes `LAG_DEFAULT`, `LATE_GRACE`, `WINDOW_PERIODS` for tests.

**Only when used.** `stmtFix.whenUsed[accountId]` (Credit cards › History › Statement links, next to the
manual-download toggles; `ETStatements.setWhenUsed(id, on)`). Such an account is never `late` and never
`missing`; its expected date rolls forward to the next cycle that has not yet passed; status
`when-used`; Coming up lists nothing for it except a pending card due. The app only SUGGESTS it
(`row.suggestWhenUsed`, shown as an "Only when used?" hint, never switched on by itself) when the
history has at least two gaps of 2 or more cycles between statements, the stretch from the last
statement to now counting as one. Card due = latest statement `dueDate` / owed closing / `minPayment`, else the
newest billing reminder in `BILLING` for that card (linked like the alerts) dated after the last
statement (date only, no amount).

**Was it paid?** A card's own payment line only arrives with its next statement, so the evidence is
on the bank side: bank-account lines typed `card-payment` dated after the card statement and up to
the due date + 3 days (`PAY_GRACE`). A line belongs to a card when its text has the card's last four
digits; else when its amount equals that card's due amount or minimum; else when its text names
the card's bank and only one card of that bank is due. The card's own payment lines after the
statement count too. Paid = payments ≥ the minimum (or the amount owed when there is no minimum),
or nothing owed. When the due date has passed unpaid, the bank statements decide: only when every
bank account that pays cards (every bank account if none has yet) has a statement dated on or after
the due date + 3 days is it `overdue`; otherwise it is `unconfirmed` ("Payment not confirmed yet",
neutral). Rows carry `paid, overdue, unconfirmed, payment: {amount, lines, from: 'bank'|'card'|null}`
and `pay` ∈ `nothing-owed | paid | overdue | unconfirmed | due` (null without a due date).
`homeComingUp()` due items carry `status` (`due | unconfirmed | overdue`); an unconfirmed or
overdue due stays in the list after its date until it is paid or the next statement replaces it.
`ETStatements.calendarRows()` returns the live rows.

Status, first that applies: `overdue`, `manual` (owner-flagged source and the expected statement date has
come; not for a when-used account), `late` (> 3 days past the end of the arrival window; never for a
when-used account), `due-soon` (due within 7 days, unpaid), `unconfirmed`, `when-used`, else `on-time`.
`homeComingUp()` items: `{date, kind, account (label), accountId, label, amount?}` for the next 14
days plus late/overdue/manual, sorted by date then kind (missing, manual, due, statement). A
`statement` ("expected") item is dated the window start (today when the window has begun) and carries
`window` ("5–8 Nov") and `until`; it stays until the statement turns late. A `missing` item is dated
the window end. Home › Data freshness reads `calendarRows()` and shows `Next <nextText>` on every statement
account, with a badge for `late`, `manual` and `when-used` (a when-used account is never `Stale`).

## 7. Statement pieces (`window.ETBooks`, `js/books.js`, 2026-12-10)

The Balance sheet, Income statement, Trial balance and General ledger follow the owner's EO Ledger
layout (UX-GUIDELINE §11.10e): one table each, dates picked from the column headers, every figure
opens its ledger. Other modules (the Reported CALS page, `js/cals.js`) build the same kind of page
from these pieces instead of copying them. Everything returns HTML strings; clicks are handled by
books.js's own `data-bk` dispatcher, so a page using them needs no listeners of its own. Load order:
after `books.js`.

| Piece | What it does |
|---|---|
| `registerPicker(kind, def)` | Registers a column-header date picker. `def = {type: 'asof' \| 'range', title, get() → 'YYYY-MM-DD' \| [from, to], set(value, presetKey \| null), presets?, active?() → presetKey, after?()}`. `presets` is `[[key, label, () → value]]` (or a function returning it); default: Today / End of last month / End of last year (as-of) or Today / This month / Last month / This year (range). `after` defaults to `renderAll()`. Throws without `get` and `set`. |
| `hdrPick({kind, label, sub?, short?, cls?, id?, th?})` | The header cell: a `button.bk-hdrbtn[data-bk=pick][data-pk=kind]` (label ▾, `aria-haspopup="dialog"`, `aria-expanded`) with the sub-label under it. `short` is the label on phones. `th: false` returns the button only. Opens a popover (`#bkPick`) on web, a sheet on phones: quick picks, date field(s), Show; an inverted range is refused. |
| `pickChip(kind, text)` | A chip that opens the same picker (the phone row above the table). |
| `openPicker(kind, btn?)`, `closePicker()` | Open or close a picker directly. |
| `groupRows({rows, tds, sec?, fold?, keepRoot?})` | Account rows grouped under their chart headers. `rows = [{code, values: [...], name?, badge?, sub?, muted?}]`; `tds(values, target, item)` returns the amount cells, `target = {codes, label, kind: 'group' \| 'account', code}`. Groups carry the sum of the rows under them and a fold chevron (the chart's own fold set); accounts are indented by level; a single header over every row is left out (the section row already names it); codes not in the chart come last. Returns `{html, totals, codes, items}`. `groupTree` is the same tree without HTML; `xlTree(rows, vals)` gives its Excel rows. |
| `pairTDs(cur, prev, target, {cur: {from, to}, prev: {from, to}, dir?, curFirst?, cls?})` | Two figures and the change (amount and %), cells `data-k="cur" \| "prev" \| "chg"`. On phones only `cur` shows, with the other figure and the change in a sub-line. |
| `figureHTML(value, codes, from, to, label)` / `figureCell(...)` | A clickable figure. One account code opens `openLedger(code, from, to)`; several open `openLedgerGroup(codes, from, to, label)`. A zero figure is not a link. |
| `checkHTML(diff)` / `checkCell(diff, cls?)` | `0 ✓` in `--good`, or the amount off in `--bad` (`data-ok` 1/0). |
| `openLedger(code, from?, to?)`, `openLedgerGroup(codes, from?, to?, label)` | The General ledger for one account, or filtered to a set of accounts with a removable "Group: label" chip. Also on `window`. A header code opens as the group of accounts under it. |
| `secRow(key, label, ncol)`, `money`, `plain`, `chgHTML`, `xlReport`, `xlCmp`, `gateHTML`, `bookReady`, `accOf`, `nameOf`, `leavesOf`, `STMT_HELP` | The section row, formatting, the Excel writer and the book gate the statements use. |
| `dates` | `todayISO, addDays, mStart, mEnd, shiftKeepEnd, rangeFor, asOfFor, rangeLabel, dLong, dShort, dayLabel, validD`. |
| `presets` | `{range, asOf}`: the default quick-pick lists `[[key, label]]`. |

New CSS for these lives in books.js's CSS block and is scoped `bk-`.

**Reported CALS page** (`js/cals.js`, key `cals`, Books group, order 45 = right after the Balance sheet, icon
`scale`, `needs: 'books'`, loaded right after `js/books.js`; UX-GUIDELINE §11.10e). Built only from the
pieces above and `ledgerLib.bs` / `ledgerLib.pl`; its own CSS is scoped `cl-`; its own buttons use
`data-cl` (Biaya Hidup Save, Download Excel), everything else goes through books.js's `data-bk` handler.
- Dates: pickers `cals-start` and `cals-end` (as-of, any day). Start defaults to 31 Dec of last year,
  end to today (both follow the calendar until picked). Start is the balance at the end of that day;
  the period is start + 1 day → end. An end before the start is read the right way round.
- Reported = `isReported(code)` (index.html: `STATE.declared[code] !== false`), for assets and
  liabilities. Not-reported ones leave the sections for the footer. A code not in the chart counts as
  reported, on its balance-sheet side (bsOf puts it among the assets), badged "Not in your chart".
- Formula, with A_R / A_N reported / not-reported assets, L_R / L_N liabilities, Eq = `bs().totalEquity`
  (equity accounts + both earnings lines, so year-end closings net out), income / expense / net from
  `pl(start + 1, end)` (year-end journals left out), BH = `STATE.calsBH[end year].amount` (0 if none):
  - H (2026-12-14) = Σ (end − start) over the Hibah accounts: equity rows whose own name, or a parent
    group's name, starts with "Hibah" (case-insensitive; `ETCals.isHibah(row)`).
  - expected = A_R(start) + income + H − BH; difference = A_R(end) − expected.
  - breakdown: −expense · +BH · (ΔEq − net − H) "other equity changes" (Hibah codes left out) · ΔL_R · ΔL_N · −ΔA_N. While the
    book balances (A = L + Eq at both dates) it adds up to the difference exactly; the total row says
    "= difference ✓" when |sum − difference| < 1.
- Ledger links: start figures open the ledger up to the start date; end figures and period lines
  from start + 1 to end; the earnings lines as on the Balance sheet.
- Since 2026-12-14 a tab of Financial statements (tab key `cals`), not a page: `ETCals.view()` returns
  `{desc, actions, body}` and js/books.js `renderStatements` draws the head and tabs around it.
- `window.ETCals` = `{data(), parseRupiah(text), bhSave(year, text), bhRec(year), dates(), isHibah(row), view()}`; `data()` also
  returns `hibah` and `hibahCodes` (for tests;
  `parseRupiah`: "85.000.000", "Rp 85.000.000", "-1.000" → whole rupiah, "" → null = clear, else NaN).
- Excel: `reported-cals-<start>_<end>.xlsx`, the table, then the calculation and the breakdown.

**Cash flow** (`js/cashflow.js`, 2026-12-14, UX §11.10g; tab key `cf` of Financial statements; loaded after js/cals.js):
- Current assets (`foundCA()`, fixed 2026-12-15): how = `group`: postable asset accounts under the top-most
  asset header named "Current assets" / "Aset lancar" / "Aktiva lancar" / "Harta lancar" (a name with
  "other"/"lain"/"lainnya" only when no other matches), plus postable asset accounts outside every asset
  header whose `type` is a current one (Cash/Bank, Accounts Receivable, Inventory, Prepaid Tax / Other CA,
  Other Current Asset, Indonesian names); else how = `type`: every postable asset account of a current
  type; else how = `code`: under the header 1100. `currentAssets()` = (found ∪ `STATE.cfCurrent.add`) −
  `drop`, postable asset accounts only. None → the `#cfNone` state with a Choose accounts button.
  Since 2026-12-15 the tab is current assets only: no left-out accounts and no Hibah rule (owner: separate
  cash flows come later).
- Dates: pickers `cf-start` / `cf-end` (`ETBooks.registerPicker`), default 31 Dec of last year → today; period
  start + 1 → end; posted journals only.
- Per posted journal in the period (`moveOf`): m = Σ current-asset lines (debit +). m > 0 → money in, m < 0 →
  money out (kept negative); net = in + out. A move between two current-asset accounts nets to 0.
- Check: net = `bs(end)` − `bs(start)` over the current assets (|diff| < 1 → ✓).
- `window.ETCashflow` = `{view(), data(), dates(), currentAssets(), foundCA(), moveOf(voucher, CA), setCurrent(ids), currentSheet()}`;
  `currentAssets()` → `{head, how, found, codes, add, drop}`;
  `data()` → `{S, E, from, ca, start, end, T: {inn, out, net, nIn, nOut}, months: [{ym, from, to, inn, out, net, nIn, nOut}], diff, ok, empty}`
  (`empty`: no money at the start or end and no journal moved the counted accounts).
- Excel: `cash-flow-<start>_<end>.xlsx`.
