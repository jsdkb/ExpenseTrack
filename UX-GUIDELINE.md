# ExpenseTrack — UX Guideline

**Version 1.4 · 2026-11-11 · Status: FINAL — v1.0 approved 2026-10-15; v1.1 ("calm private-banking"
brand and home-screen revision) approved 2026-10-16; v1.2 (wealth tracker v2: Home, Books, Plan,
statement-corrected spending) 2026-11-03; v1.3 (simpler Chart of accounts and Month-end, §11.7,
§11.10) 2026-11-06; v1.4 (Books copied from the owner's ERP: journals, periods, ERP chart,
filter kit, compare, §11.10b–c) 2026-11-11; v1.5 (Ask Claude assistant on every page, §11.13)
2026-11-12; v1.6 (spending to journals, clearer chart merged with Accounts, grid journal editor,
one-flow Month-end, §11.10d) 2026-11-13; v1.7 (statements in EO Ledger's layout, Reported tick,
Reported CALS, §11.10e) 2026-12-10; v1.8 (one Financial statements page with tabs, Hibah in
Reported CALS, §11.10f) 2026-12-14; v1.9 (Entries page, four statement tabs, Cash flow, §11.10g)
2026-12-14**

This document is the design source of truth for ExpenseTrack on web and mobile. Every UI change
should follow it; anything that needs to break a rule here should update this file first.

It is Phase 1 ("UX foundation") of growing ExpenseTrack from a credit-card tracker into a personal
wealth tracker, so it plans navigation and layout for sections that do not exist yet (Net Worth,
Accounts, Month-end Close).

**Visual reference:** the "Algorithmic Trading Dashboard" (OnlyGenius) by ZeeFrames, an Awwwards
nominee (March 2026) — https://www.awwwards.com/sites/algorithmic-trading-dashboard. We borrow its
*qualities* — near-black cards, a headline number, clear charts — not its layout or its assets.

**v1.1 direction — "calm private-banking" (user, 2026-10-16):** the v1.0 pixel wordmark, glitch,
orange→violet glow and 8-bit art read as a gamer aesthetic. v1.1 replaces them with a restrained,
institutional look: one typeface, a geometric monogram, solid accent colour used sparingly, no glow
anywhere, and a home screen organised like a financial statement rather than a row of tiles.

> **Privacy rule applies to this file too.** The repo is public. Every number, merchant and date in
> the examples below is a placeholder. Never paste real figures into this guideline or into mockups
> that get committed.

---

## Contents

1. [Design principles](#1-design-principles)
2. [Decisions on record](#2-decisions-on-record)
3. [Information architecture & navigation](#3-information-architecture--navigation)
4. [Layout, grid & breakpoints](#4-layout-grid--breakpoints)
5. [Design tokens](#5-design-tokens)
6. [Typography](#6-typography)
7. [Iconography](#7-iconography)
8. [Components](#8-components)
9. [Data visualisation](#9-data-visualisation)
10. [Mobile patterns](#10-mobile-patterns)
11. [Screen blueprints](#11-screen-blueprints)
12. [States: loading, empty, error, offline](#12-states-loading-empty-error-offline)
13. [Brand (v1.1)](#13-brand-v11)
14. [Content, numbers & formatting](#14-content-numbers--formatting)
15. [Motion](#15-motion)
16. [Accessibility](#16-accessibility)
17. [Implementation notes (mapping from today's code)](#17-implementation-notes-mapping-from-todays-code)
18. [Rollout increments](#18-rollout-increments)
19. [Review checklist](#19-review-checklist)
20. [Open items](#20-open-items)

---

## 1. Design principles

1. **Numbers first, chrome last.** The interface is a quiet dark frame; the money is the brightest
   thing on screen. If a decoration competes with a figure, the decoration loses.
2. **Answer the question in one glance.** Every screen opens with the answer to its main question
   ("How much have I spent this month?", "What do I owe and when?") before any detail.
3. **Calm everywhere.** The brand is quiet: an Inter wordmark and a monogram, never glow, pixel art
   or decorative gradients. Confidence comes from typography, spacing and alignment.
4. **Colour means something.** Accent = interactive. Category colours = the same category everywhere.
   Green/red = good/bad *for you*, not up/down.
5. **Same app, two postures.** Web is for analysis (wide, side-by-side, hover detail). Mobile is for
   checking and fixing (thumb reach, swipe, sheets). Both have full feature parity — mobile reports
   are complete, just re-flowed.
6. **Never lose the user's work.** Destructive actions are undoable; sync state is always visible;
   cached data is labelled as cached.
7. **Private by default.** No personal data in code, in this guide, or in URLs. Optional "hide
   amounts" mode for public places (see [Open items](#20-open-items)).

---

## 2. Decisions on record

| Topic | Decision | Why |
|---|---|---|
| Direction | "Calm private-banking" (v1.1) — dark, sleek cards; restrained colour; statement-style home | v1.0 "calm terminal" + bold branding read as gamer; user asked for more professional (2026-10-16) |
| Primary accent | EO ink (neutral, since 2026-12-22; blue-violet before) | Owner: follow EO's colour tone |
| Navigation | Web: left sidebar. Mobile: bottom tab bar | Best usability for 4–5 top-level sections: always visible, one thumb-tap away. Hamburger menus measurably reduce navigation use |
| Feel / density | Balanced | User's choice: generous cards, but the key numbers and lists visible without much scrolling |
| Theme | Dark default + manual light toggle in Settings | User's choice |
| Icons | Thin line icons (Lucide), no emoji | User's choice; more premium and consistent |
| Home KPIs | Spend-first: This month spend · CC outstanding/due · Avg per month · Biggest category | User's choice |
| Mobile jobs | Quick status, categorise & notes, review subscriptions, full reports | User uses the phone for all four — so mobile must be complete, not a lite version |
| Scope | ExpenseTrack only, full future IA planned | User's choice |
| Branding placement | Monogram + Inter wordmark in the sidebar, sign-in and loader; nothing decorative | Designer's call (delegated), revised in v1.1 |
| Font | Inter only (UI and wordmark) | v1.1 dropped Silkscreen; see §6 |
| Currency display | `Rp` prefix in UI; `IDR` only where currencies sit side by side | Local convention, shorter; see §14 |

---

## 3. Information architecture & navigation

### 3.1 Sitemap

| Section | Contains | Comes from today | Ships in |
|---|---|---|---|
| **Home** (landing page) | Net worth, real savings, the wealth bridge, liquidity, debts, coming up, data freshness (§11.11) | Snapshot + books + statements | v2 (2026-11-03) |
| **Spending** (key `overview`; was two pages, Daily spending and Spending, merged 2026-11-16) | One page, two views (§11.2). **Transactions:** the month's figure with its trend, key figures, the transactions list — e-mail alerts corrected by the statements. **Insights:** KPIs, monthly and category charts, month so far, cash flow, categories, bank split, top merchants and transfers, recurring charges | Overview + Reporting tabs | Phase 1, merged 2026-11-16 |
| **Credit Cards** | Per-card position, estimated billing, paid-through history, current-balance transactions; sub-tab **Foreign currency** | CC Position + Foreign Currency tabs | Phase 1 |
| **Checks** (key `checks`) | The one place for statement matching (§11.14), laid out like a statement: pick an account and a statement period, then one row per transaction with the statement's amount and the app's side by side, so what is not in yet stands out; totals and the difference at the foot | Statement file + e-mail alerts + the owner's decisions in the Drive file (`stmtFix`) | Round 2 (2026-11-17) |
| **Net Worth** | Net worth over time, Book/Market toggle, assets vs liabilities by group, what changed, card tie-out, allocation | Monthly snapshot of the accounting book | Phase 2 (shipped 2026-10-16) |
| **Accounts** | All accounts grouped with subtotals, balance history, "declared in tax return" flag | Same snapshot | Phase 2 (shipped 2026-10-16) |
| **Month-end Close** | Close status: positions vs books → journal entries → re-check → closed (the close runs in chat with Claude) | Snapshot `closes` | Phase 3 (shipped 2026-10-16) |
| **Cash Movements** | Money in vs out per month, where it came from / went, accounts with statement tie-out, re-taggable transactions | `cash-movements.json` (`et-cash/1`) from the local bank-statement pipeline | Shipped 2026-10-22 |
| **Income** | Income the user types in (date, payer, receiving account, income account), one Accurate voucher per receipt | Drive file (`income`) | Shipped 2026-11-03 |
| **Investment returns**, **SPT** (Wealth group; tabs SPT vs Real · SPT pack, §11.12a) | Cost vs market and return per holding; year-end assets/liabilities, receivables, currency exposure for the tax return | Snapshot | v2 |
| **Books** group | Chart of accounts, Entries (Journals · General ledger tabs), Financial statements (Balance sheet · Income statement · Reported CALS · Cash flow tabs), Trial balance, Periods, Audit trail (§11.10, §11.10e, §11.10f, §11.10g) | `books.json` (`et-books/1`) | v2 |
| **Plan** group | Budgets (pace per category), Goals (§11.12) | Drive file (`budgets`, `goals`) | v2 |
| **Settings** | Appearance (theme), categories & rules, auto-note rules, date-category rules, FX rates, data (sync, export, sign out), about | Scattered controls today | Phase 1 |

**Rule: sections appear in navigation only once their phase ships.** No "coming soon" tabs.

### 3.2 Web — left sidebar

```
┌──────────────────────┐
│ ▣ ExpenseTrack       │  ← monogram + Inter 600 wordmark, 56px tall area
├──────────────────────┤
│ ⌂ Home               │  ← landing page; active: accent-soft fill, accent-text label, 3px left bar
│ ◎ Spending           │  ← one item; its two views switch inside the page (§11.2)
│ ▭ Credit Cards       │
│ ☑ Checks           6 │  ← always; the count is the open items (§11.14), nothing at 0
│ ─ WEALTH ─────────── │  ← group label
│ ◇ Net Worth          │
│ ⇄ Cash Movements     │  ← always; hosts its own connect step, like Net Worth
│ ▥ Income             │  ← this and the rest of the group once a snapshot exists
│ ↗ Investment returns │
│ ▤ Accounts           │
│ ✓ Month-end Close    │
│ ▧ SPT                │
│ ─ BOOKS ──────────── │  ← always (each page shows its own import step)
│   Chart of accounts · Journals · General ledger ·
│   Balance sheet · Reported CALS · Income statement ·
│   Trial balance
│ ─ PLAN ───────────── │
│   Budgets · Goals    │
│                      │
│        (spacer)      │
├──────────────────────┤
│ ● Synced · 2m ago    │  ← sync status, click = sync now
│ ⚙ Settings           │
│ (avatar) Signed in ▾ │  ← menu: Export, Sign out
└──────────────────────┘
```

- Width **240px** at ≥1024px; **72px icon-only rail** at 768–1023px (labels appear as tooltips).
- Item: 40px tall, 12px horizontal padding, icon 18px + label 14/500, radius 10.
- Keyboard: ↑/↓ moves between items, Enter activates; the sidebar is a `<nav>` landmark.
- **Open-items count (2026-11-17).** A menu item may carry one small count at its right edge: a
  20px-tall pill, `micro` 600, `--warn-soft` fill with `--warn` text (the same tone as the `Check`
  chip: it means "waiting for you"). It shows only when the count is above 0; at 0 nothing is drawn,
  not a "0" and not a tick. On the 72px rail it sits on the icon's top-right corner. The item's
  tooltip and accessible name say it in words ("Checks, 6 open"). Today only **Checks** has one
  (lines to sort + alerts to check). A count is never used for news or totals, only for items that
  need a decision.

### 3.3 Mobile — bottom tab bar + top app bar

```
┌─────────────────────────────┐
│ Spending    ⟳● [This mo▾]  + │ ← top app bar 56px: title · sync dot · period chip · add
├─────────────────────────────┤
│                             │
│          content            │
│                             │
├─────────────────────────────┤
│  ⌂     ◎      ▭     ◇     ⋯  │ ← bottom bar 64px + safe-area inset
│ Home Spending Cards NetW. More│
└─────────────────────────────┘
```

- **Tabs (v2):** Home · Spending · Cards · Net Worth · More — exactly these five. "Spending" is the
  one merged Spending page (§11.2); it opens on its Transactions view, and Insights is one tap
  away on the page's own switch. (Phase 1 was Overview · Spending · Cards · More.) Never more than 5.
- **More** opens a full page list in menu order: Checks (with its open-items count, §3.2, before
  the chevron), the Wealth pages not in the bar, the Books pages, Budgets, Goals, then Settings,
  Export, Sign out. There is no second Spending entry. The bottom bar itself does not change.
- Active tab: accent icon + label, a 32×4px accent pill above the icon. Inactive: text-3.
- Tapping the active tab again scrolls its page to top.
- The bar hides on scroll-down and returns on scroll-up only inside long lists; elsewhere it is fixed.

### 3.4 Page header (web)

Every page has the same header row:

```
Page title                                   [Period: This month ▾]  [ + Add ]  [⟳]
One-line description in text-2
```

Title 22/600, description 14 text-2. Right side: page-level period picker (§8.6), primary action,
refresh. Credit Cards adds a card switcher (§11.4).

**Period selectors live in the page header**, never inside a card: the month-end picker on Home and
the Books pages, the month on Budgets, the year on SPT pack, the date range on General ledger and
Journals. One selector drives the whole page; on phones the header wraps and the selector goes
full width under the title.

---

## 4. Layout, grid & breakpoints

| Name | Width | Nav | Columns | Page padding | Gutter |
|---|---|---|---|---|---|
| `xs` | < 480 | bottom bar | 4 | 16 | 12 |
| `sm` | 480–767 | bottom bar | 4 | 16 | 12 |
| `md` | 768–1023 | 72px rail | 8 | 24 | 16 |
| `lg` | 1024–1439 | 240px sidebar | 12 | 32 | 20 |
| `xl` | ≥ 1440 | 240px sidebar | 12 | 32 | 24 |

- Content max-width **1360px**, left-aligned next to the sidebar (not centred — avoids a floating
  island on ultrawide screens).
- Vertical rhythm between card rows: **20px** (lg+), **12px** (mobile).
- Replace today's single 640px breakpoint with the set above. Mobile behaviour starts at `< 768`.
- Card spans (12-col): KPI 3 each · main chart 8 + side card 4 · full-width tables 12.
  On `md`: KPI 4 each (2×2) · charts 8 full. On mobile everything is full width except KPIs (2×2).

---

## 5. Design tokens

All tokens are CSS custom properties on `:root`, overridden under `[data-theme="light"]`.
Names are semantic (what it's *for*), never literal (what colour it *is*).

### 5.1 Colour — surfaces & text

**Colour tone since 2026-12-22 (owner: "follow EO colour tone"):** the owner's EO Ledger dashboard —
neutral graphite in dark, cool grey in light, no brand hue. The accent is EO's "ink" (light grey on dark,
near-black on light). Category and chart-series colours (§5.4) are data colours and stay as they are.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--bg` | `#0E1013` | `#DCDCE1` | App background |
| `--bg-nav` | `#121418` | `#EEEEF1` | Sidebar, bottom bar, top bar |
| `--surface-1` | `#171A1F` | `#F7F7F9` | Cards |
| `--surface-2` | `#1E2127` | `#ECECEF` | Inputs, hover, nested panels, table header |
| `--surface-3` | `#23272E` | `#FFFFFF` | Popovers, menus, sheets, tooltips |
| `--border` | `rgba(255,255,255,0.10)` | `rgba(0,0,0,0.075)` | Card and divider lines |
| `--border-strong` | `rgba(255,255,255,0.16)` | `rgba(0,0,0,0.14)` | Inputs, focused/selected outlines |
| `--text-1` | `#E6E9EE` | `#17171A` | Primary text, numbers |
| `--text-2` | `#A3AAB5` | `#4E4E55` | Secondary text, descriptions |
| `--text-3` | `#8F96A1` | `#606068` | Labels, axis ticks, timestamps (≥4.5:1 on every surface) |
| `--scrim` | `rgba(0,0,0,0.6)` | `rgba(20,20,30,0.35)` | Behind sheets and modals |

Dark mode shows depth with **lighter surfaces, not shadows**. Only `--surface-3` items get a shadow:
`0 18px 50px rgba(0,0,0,0.55)` (dark) / `0 18px 50px rgba(20,20,30,0.22)` (light).

### 5.2 Colour — accent & brand

| Token | Dark | Light | Use |
|---|---|---|---|
| `--accent` | `#D5DAE2` | `#17171A` | Primary button fill, active pill, toggles (EO ink) |
| `--on-accent` | `#0E1013` | `#FFFFFF` | Text and icons on `--accent` (never a fixed `#fff`) |
| `--accent-hover` | `#E6E9EE` | `#2C2C31` | Hover/pressed fill |
| `--accent-text` | `#D5DAE2` | `#17171A` | Links, active nav label |
| `--accent-soft` | `rgba(213,218,226,0.12)` | `rgba(23,23,26,0.08)` | Active nav background, selected chip |
| `--grad-primary` | `linear-gradient(135deg,#2C364C 0%,#3B475F 100%)` | same | Avatar only (EO's slate "anchor") |
| `--brand-panel` | `#0E1013` + 1px ledger grid at 4% | same (the panel stays dark in both themes) | Sign-in left panel only (§11.1) |

Swipe actions on the mobile list use fixed fills with white text in both themes: note `#2C364C`,
category `#3A3F4A`, split `#55555C`, delete `#A32020`.

### 5.3 Colour — semantic

| Token | Dark | Light | Soft background (dark / light) |
|---|---|---|---|
| `--good` | `#6FCB9A` | `#17693F` | `rgba(111,203,154,0.14)` / `rgba(28,122,74,0.10)` |
| `--bad` | `#EE8A84` | `#A32020` | `rgba(238,138,132,0.14)` / `rgba(163,32,32,0.10)` |
| `--warn` | `#E9B45B` | `#7A4F00` | `rgba(233,180,91,0.12)` / `rgba(245,194,75,0.22)` |
| `--info` | `#9DB4D8` | `#2C4F82` | `rgba(157,180,216,0.14)` / `rgba(44,79,130,0.10)` |

All of them measure ≥4.5:1 on every surface in their theme (light `--good` darkened from EO's `#1C7A4A`,
which measured 3.9:1 on `--bg`). Before 2026-12-22 the app used a blue-violet accent (`#5B5BF0` /
`#4F46E5`) on blue-black surfaces.

**Meaning rule:** colour the *consequence*, not the direction.

| Metric | Goes up | Goes down |
|---|---|---|
| Spend, CC outstanding, fees | `--bad` | `--good` |
| Net worth, savings, income | `--good` | `--bad` |
| Change within ±2% | `--text-2` (neutral) | `--text-2` |

Always pair colour with an arrow (▲/▼) and a sign, so meaning never depends on colour alone.

### 5.4 Colour — categories

Fixed: a category keeps its colour on every chart, chip and row, in both themes. Replaces today's
muted `CATEGORIES` colours with a vivid set tuned for the dark UI.

| Category | Dark | Light | Lucide icon |
|---|---|---|---|
| Food & Dining | `#FF8A3D` | `#EA580C` | `utensils` |
| Groceries | `#34D399` | `#059669` | `shopping-basket` |
| Transport | `#3B82F6` | `#2563EB` | `car` |
| Shopping | `#EC4899` | `#DB2777` | `shopping-bag` |
| Tech & Subscriptions | `#8B5CF6` | `#7C3AED` | `laptop` |
| Travel | `#22D3EE` | `#0891B2` | `plane` |
| Fuel | `#FACC15` | `#CA8A04` | `fuel` |
| Telecom | `#14B8A6` | `#0D9488` | `smartphone` |
| Entertainment | `#F43F5E` | `#E11D48` | `clapperboard` |
| Sports | `#84CC16` | `#65A30D` | `dumbbell` |
| Religion | `#C084FC` | `#9333EA` | `heart-handshake` |
| Foreign | `#F59E0B` | `#D97706` | `globe` |
| Ad Hoc | `#E879F9` | `#C026D3` | `pin` |
| E-wallet | `#D6A06B` | `#9A5B2E` | `wallet` |
| Transfer | `#94A3B8` | `#64748B` | `arrow-left-right` |
| Others | `#6B7280` | `#6B7280` | `circle-ellipsis` |

- **User-created categories** (stored in Drive) get a colour from an overflow ring
  (`#A3E635 #2DD4BF #FB923C #F472B6 #818CF8 #FDE047`) chosen by a stable hash of the name, and the
  `tag` icon.
- Transfer and Others are deliberately grey: they are not "real" spend and should recede in charts.

### 5.5 Spacing, radius, size

| Token | Value |
|---|---|
| `--space-1 … --space-12` | 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 (px; 4px base) |
| `--radius-xs` | 6 — badges, tiny chips |
| `--radius-sm` | 10 — buttons, inputs, nav items, rows |
| `--radius-md` | 14 — cards |
| `--radius-lg` | 20 — sheet top corners, modals |
| `--radius-pill` | 999 — chips, segmented control, status pill |
| `--card-pad` | 20 (lg+) · 16 (mobile) |
| `--tap-min` | 44 — minimum touch target |
| `--topbar-h` / `--bottombar-h` | 56 / 64 (+ `env(safe-area-inset-bottom)`) |

---

## 6. Typography

**Families**

- **Inter** (Google Fonts, weights 400/500/600/700) for everything. Enable tabular figures on all
  numbers: `font-variant-numeric: tabular-nums;` — every digit is the same width, so amounts line up
  and don't jitter when they change.
- **Wordmark:** Inter 600, mixed case "ExpenseTrack", −0.01em tracking, next to the monogram (§13).
  v1.1 removed the Silkscreen pixel font entirely.
- Fallback stack: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.

**Scale**

| Role | Web | Mobile | Weight | Notes |
|---|---|---|---|---|
| `display` | 40/44 | 32/36 | 600 | Hero number on Net Worth / sign-in |
| `kpi` | 28/32 | 22/28 | 600 | KPI values; tabular |
| `h1` page title | 22/28 | 20/26 | 600 | |
| `h2` card title | 15/20 | 15/20 | 600 | |
| `body` | 14/20 | 15/22 | 400 | Mobile body slightly larger for readability |
| `body-strong` | 14/20 | 15/22 | 600 | Merchant names, amounts in rows |
| `small` | 13/18 | 13/18 | 400 | Descriptions, secondary row line |
| `label` | 12/16 | 12/16 | 500 | KPI labels, table headers; +0.02em tracking |
| `micro` | 11/14 | 11/14 | 500 | Badges, chart ticks. Never smaller than 11 |

- Form inputs on mobile use **16px** text — anything smaller makes iOS Safari zoom the page on focus.
- Currency prefix inside a KPI renders at 60% of the value size in `--text-2`
  (e.g. <small>Rp</small> **12.345.678**).
- Sentence case everywhere ("Biggest category", not "BIGGEST CATEGORY"). Uppercase only for sidebar
  group labels and statement-strip labels (`micro`, 0.08em tracking, `--text-3`).

---

## 7. Iconography

- **Set:** Lucide (ISC licence), outline style, **1.75px stroke**, sizes 16 (inline), 18 (nav, buttons),
  20 (bottom bar), 24 (empty states use 40–48).
- **Delivery:** inline SVG `<symbol>` sprite at the top of `index.html`, used via
  `<svg><use href="#i-car"/></svg>`. No icon CDN, no build step — fits the single-file rule.
- Icons inherit `currentColor`. Category icons sit in a 28px rounded square (`--radius-sm`) filled
  with the category colour at 16% opacity, icon in the full category colour.
- **No emoji anywhere in the UI.** Table titles today such as "📋 Estimated Billing" become
  icon + title (`receipt` + "Estimated billing").

Core icon map:

| Use | Icon | Use | Icon |
|---|---|---|---|
| Overview | `layout-dashboard` | Sync | `refresh-cw` |
| Spending | `chart-pie` | Add | `plus` |
| Credit Cards | `credit-card` | Edit / note | `pencil` |
| Net Worth | `trending-up` | Split | `split` |
| Accounts | `landmark` | Delete | `trash-2` |
| Month-end Close | `calendar-check` | Category | `tag` |
| Settings | `settings` | Subscriptions | `repeat` |
| More | `ellipsis` | Export | `download` |
| Foreign currency | `globe` | Filter | `sliders-horizontal` |
| Calendar / period | `calendar` | Search | `search` |

---

## 8. Components

Each component lists anatomy, states, and web vs mobile differences.

### 8.1 Card (base container)

- `--surface-1`, 1px `--border`, `--radius-md`, padding `--card-pad`.
- **Header:** icon (optional, 16, `--text-3`) + title (`h2`) + optional description (`small`, `--text-2`)
  on the left; optional per-card control (period dropdown, "See all" link) on the right.
- Hover (web, only if the whole card is clickable): border → `--border-strong`, 120ms.
- Never nest a card in a card; use `--surface-2` panels inside instead.

### 8.2 KPI card

```
┌────────────────────────────┐
│ [icon] This month spend    │  label 12/500 text-3, icon in 24px soft square
│ Rp 12.345.678              │  kpi 28/600 text-1 (prefix 60% text-2)
│ ▲ 8% vs last month         │  micro/small, coloured by meaning (§5.3)
└────────────────────────────┘
```

- Row of 4 on `lg+`, 2×2 grid on `md` and mobile (KPI value drops to 22px).
- Optional 7-point sparkline in the bottom-right on `lg+` only (40×20, stroke 1.5, no axes).
- Clickable → jumps to the detail (e.g. Biggest category → Spending filtered to that category).
- **Biggest category** KPI shows the category chip (icon + name) as the value, amount as the sub-line.
- **CC outstanding / due** KPI sub-line shows the due countdown: "Due in 6 days · 25 Oct";
  `--warn` when ≤ 7 days, `--bad` when overdue.
- Loading: skeleton bars at the exact sizes of label/value/sub-line (§12).

### 8.3 Buttons

| Variant | Look | Use |
|---|---|---|
| Primary | `--accent` fill, white text, 600 | One per view: Save, Add, Sync now |
| Secondary | `--surface-2` fill, 1px `--border-strong`, `--text-1` | Cancel, Export, secondary actions |
| Ghost | transparent, `--text-2`, hover `--surface-2` | Toolbar actions, "See all" |
| Destructive | `--bad` text on `--bad` soft fill; solid `--bad` only inside a confirm | Delete |
| Icon button | 36px square (44 on mobile), ghost style, needs `aria-label` | Refresh, close, more |

Sizes: 36px tall (web), 44px (mobile). Radius `--radius-sm`. Pressed: scale 0.98, 120ms.
Disabled: 40% opacity, no hover. Loading: label stays, spinner replaces the icon, width does not change.

### 8.4 Chips & badges

- **Filter chip** (pill, 32px): `--surface-2`; selected = `--accent-soft` + `--accent-text` + check icon.
- **Category chip:** 24px tall pill, category icon + name, category colour at 16% fill, text `--text-1`.
  Tappable wherever it opens the category picker.
- **Status badge** (`micro`, `--radius-xs`): `OK` (good), `Fail` (bad), `Pending` (warn),
  `Excluded` (neutral `--surface-2`). Replaces today's "✓ OK / ✗ Fail" spans.
- **Bank badge:** neutral badge with the bank's short code; no bank logos (trademark + extra assets).
- **Rule for list rows (2026-11-16): a row shows a label only when something needs the owner.
  Normal is silent.** A row that matched its statement, came from a statement, is posted or is
  already in the book carries no chip: that is the expected state, and the detail stays one tap
  away (the statement sheet, the Checks page, the voucher panel). Chips left on rows are
  the ones that ask for a decision or warn that a figure is not final: `Check`, `Draft`, `Void`,
  `Failed`, and the exclusion marks on the Credit cards table.

  | Row | Shows | Never shows |
  |---|---|---|
  | Spending transaction (table and phone list) | `Check` (warn) when the alert is missing from a closed statement and undecided; `Draft` (info) when its journal is still a draft; `Failed` | `Statement ✓`, `From statement`, `Excluded`, `In book` |
  | Credit cards current-cycle table, Cash movements rows | `Draft` (info); the cards table keeps `Excluded from balance` and `Removed from Overview` | `In book` |
  | Journals list | `Draft` (info), `Void`; the kind as small grey text, not a chip | `Posted`, the line count, the Accurate reference, the `AI · n of m` chip (all three are in the voucher panel) |

  `Check` is a small warn chip and a button: title "Not on the statement. Open to decide"; it
  opens the place where that is decided: that alert's row on the Checks sheet (§11.14), with its
  account and statement chosen, scrolled into view and marked.
- **Source badges (v2)** — say where a figure comes from, in detail views and on rows that are not
  the lists above:

  | Badge | Tone | Means |
  |---|---|---|
  | `Check` | warn | Alert missing from a closed statement, waiting in the review list (was `Not on statement`) |
  | `Book only` | neutral | A figure from the book with no market value recorded |
  | `Prepared, not in Accurate yet` | warn | A voucher the app prepared (month-end, income) that the imported book doesn't have yet |
  | `Provisional` | warn | Filled in from statements/typed income after the book's last month-end (§11.11) |
  | `Stale` / `Missing` | warn / neutral | Data freshness (§11.11) |

- **Origin badges (v3)** — on a voucher in the book (Journals panel, voucher sheet; the Journals
  list shows the same word as plain grey text), beside the
  date line: `From Accurate` neutral · `Manual` neutral · `AI` accent · `Month-end` neutral ·
  `Income` neutral; a voided voucher adds `Void` (bad). The accent is reserved for `AI` so an entry
  Claude drafted is easy to spot; the badge never implies the entry is wrong.

- **Statement calendar status** (Credit cards › History, Accounts column, Home "Coming up"):
  `On time` good · `Due soon` / `Due in n days` / `Due today` warn · `Download due` warn (a source the
  owner downloads by hand) · `Late n days` bad (statement > 3 days past the end of its expected arrival window; never for an "Only when used" account) · `Only when used` neutral (an account that sends a statement only in months it was used) · `Only when used?` neutral hint (suggested after repeated gaps, never switched on by itself) ·
  `Payment not found` bad (due date passed and the bank statements covering it show no card
  payment ≥ the minimum) · `Payment not confirmed yet` neutral (due date passed, but the bank
  statements don't reach it yet — never shown as overdue). A card row also gets a payment badge
  beside its timing badge when that one doesn't already say it: `Paid` good · `Nothing owed`
  neutral · `Payment not confirmed yet` neutral · `Payment not found` bad (Credit cards › History
  and the Accounts column alike). A passed, unpaid due stays in Home's Coming up — neutral "Payment
  not confirmed yet" or warn "Overdue" — until it is paid or the next statement replaces it; Home's
  "Next card due" skips cards that owe nothing or are paid and otherwise says "No card payment due".
- **Flag badge on a figure that is right but misleading** (`Mostly equity moves`, warn): the
  figure keeps its definition; the row gets the badge, its chart mark a 2px `--warn` outline with a
  legend entry, and every summary it feeds (averages, best/worst, year-to-date) gets a `*` and the
  footnote "Includes N month(s) that are mostly equity moves — not saved from income" (§9.3a).
  Home uses it for real-savings months where the bridge's Other is more than half the month's
  change and more than twice the median month's change.

### 8.5 Inputs

- 40px tall (web) / 48px (mobile), `--surface-2`, 1px `--border-strong`, `--radius-sm`, 16px text on
  mobile.
- Label above (`label` style), helper/error text below (`small`; error in `--bad` with icon).
- Focus: 2px `--accent-text` ring, 2px offset.
- Amount inputs: `inputmode="numeric"`, live thousands separators, `Rp` prefix inside the field.
- Selects use the custom dropdown (§8.7) on web, a bottom sheet list on mobile.

### 8.6 Period picker

One **page-level period** drives every card on the page. Options (kept from today): This week ·
This month (default) · Last month · This year · All time · Custom range.

- **Web:** a pill dropdown in the page header showing the active period ("This month ▾"). Custom
  opens a two-month calendar popover with Apply/Cancel.
- **Mobile:** a period chip in the top app bar; tap opens a bottom sheet with the options as a list
  and a date-range picker for Custom.
- **Per-card override** only for cards whose job is a *range* (e.g. the trend chart's
  "Last 6 months ▾ / 12 months / All"), shown as a small ghost dropdown in that card's header —
  exactly like the reference. Cards never silently use a different period from the page.
- The active period is written in each card's sub-title when it differs from obvious
  ("Top 10 spending · This month").

### 8.7 Dropdown / menu / popover

`--surface-3`, `--radius-sm`, shadow, 8px padding, items 36px with 16px icon. Keyboard navigable,
Esc closes, focus returns to the trigger. On mobile every menu becomes a bottom sheet.

### 8.8 Tables (web)

- Header row: `--surface-2`, `label` style, sticky when the table scrolls.
- Rows 44px, 1px `--border` dividers, hover `--surface-2`. Numbers right-aligned, tabular.
- Column order for transactions: Date · Merchant (+ note line) · Category chip · Bank · Amount ·
  row actions (visible on hover: edit, split, delete; always visible on focus). The merchant's
  sub-line carries a chip only when the row needs the owner (§8.4).
- Sortable headers show a sort arrow; current sort is announced via `aria-sort`.
- Long tables paginate at 50 rows or use "Show more"; never render thousands of rows at once.
- **Below 768px tables become row lists (§8.9).** Never shrink a table to fit a phone.
- **Statement tables** (Balance sheet, Income statement, Trial balance, SPT pack, Budgets summary):
  - section headings (Assets, Liabilities, Equity / Income, Expenses) as a full-width row in
    `label` style;
  - parent accounts **bold**, carrying the subtotal of their children; each level indents 16px;
  - totals get a 1px `--border-strong` rule on top; the grand total (net worth, net income,
    debit = credit) a double rule;
  - numbers keep their natural sign and the card's sub-title says which side is positive (§11.10);
  - below 768px the table switches to a one-column `.rows` list: name on the left, figure right,
    the same indents and rules, no horizontal scroll.
- **Ledger links:** an account name or a voucher line in any Books table opens the General ledger
  for that account and period (`openLedger`); Home's bridge parts open the Journals behind them.

### 8.9 Transaction row (list item — mobile, and compact web lists)

```
┌──────────────────────────────────────────┐
│ [■ icon]  Merchant name          -Rp 85.000│
│           Category · Bank · 14 Oct    note ✎│
└──────────────────────────────────────────┘
```

- 64px tall, 16px padding. Leading 36px category square; title `body-strong`; second line `small`
  `--text-2`; amount `body-strong` right-aligned. Refunds/credits show `+Rp` in `--good`.
- Grouped by day with sticky day headers ("Today", "Yesterday", "Mon 13 Oct") and a day total.
- The second line is quiet: category · bank, then a chip only when the row needs the owner
  (`Check`, `Draft`; §8.4). When a chip is there the text shortens with an ellipsis and the chip
  stays whole; `Check` is a button with a padded hit area and does not open the row's sheet.
- Tap → transaction detail sheet. Swipe → actions (§10.2). Long-press → multi-select mode
  (bulk categorise) — see [Open items](#20-open-items).

### 8.10 Progress bar & tracker

Borrowed from the reference's "Certification progress tracker", used for paid-through progress,
budget usage (future) and the Month-end Close stepper.

- Track 6px, `--surface-2`, pill radius; fill solid `--accent`; value label right-aligned above.
- Over 100% (e.g. over budget): fill turns `--bad`, overflow shown as a striped segment.
- Stepper: numbered dots joined by a line; done = `--good` check, current = `--accent` ring,
  upcoming = `--text-3`. Keep it to three or four plain steps (Month-end uses three, §11.7); on
  phones it stays horizontal and compact (dot over a short label and hint) rather than a vertical
  list that fills the screen.
- **Budget pace tick:** a 2px `--text-2` tick on the budget bar marks where spend would be today
  on an even pace through the month. The fill stays `--accent` and turns `--bad` once over budget;
  being ahead of the tick with a projected month-end over budget shows the `On pace to overspend`
  (warn) badge instead of recolouring the bar. Goals use the same bar with `On track` (good) /
  `Behind` (warn) / `Past its date` (bad) / `Goal reached` (good).

### 8.11 Sheets, modals, toasts

- **Mobile bottom sheet:** `--surface-3`, top radius `--radius-lg`, 4×36px drag handle, snap points
  50% and 92%, swipe-down or scrim tap to close (asks first if there are unsaved edits). Primary
  action sits in a sticky footer above the safe area.
- **Web modal:** centred, max 520px wide (720 for split editor), `--radius-lg`, Esc closes, focus
  trapped. Used for Edit, Add, Split (today's `openEditModal`, `openAddModal`, `openSplitModal`).
- **Toast:** bottom-centre (above the bottom bar on mobile), `--surface-3`, max 1 line + action,
  auto-dismiss 5s, pauses on hover. Every destructive action gets an **Undo** toast instead of an
  "Are you sure?" dialog.
- **Banner:** full-width inside the content area for persistent states (offline, sync failed,
  re-auth needed), with one action button.

### 8.12 Sync status

Always visible: sidebar footer (web), a dot in the top app bar (mobile; tap opens a status sheet).

| State | Look | Text |
|---|---|---|
| Synced | `--good` dot | "Synced · 2 min ago" |
| Syncing | spinning `refresh-cw`, `--accent-text` | "Syncing Gmail… 120 new" |
| Saving to Drive | pulsing `--info` dot | "Saving…" |
| Conflict merged | `--info` dot + toast | "Merged changes from another device" |
| Failed | `--bad` dot + banner | "Sync failed — Retry"; the banner names the likely cause in plain words, and the status sheet adds the raw Drive error under "Details" |
| Needs sign-in | `--warn` dot + banner | "Session expired — Sign in again". Any Sync/Retry button asks for the sign-in first, then finishes the sync |
| Restored | `--info` dot + toast | "Restored changes that hadn't reached Google Drive" (edits from an earlier visit whose save never landed, merged on sign-in) |

---

## 9. Data visualisation

Library stays **Chart.js 4.5** (already a dependency). Apply one global theme (§17.3) so every chart
matches automatically.

### 9.1 Chart choice

| Question | Chart | Notes |
|---|---|---|
| How is spend trending over time? | **Area line**, solid `--accent` 2px line, accent fill 16% fading to 0 | Inside the Overview summary panel and on Spending |
| Which months were high/low? | **Vertical bars**, single colour (`--accent`), current month highlighted, others at 55% opacity | |
| Where does the money go? | **Ranked horizontal bars** in category colours, value + % on the right | Primary category view. Replaces donuts as the main breakdown |
| Share at a glance | Small **donut** (≤ 6 slices + "Other"), 60% cutout, total in the centre | Secondary only, never the sole breakdown |
| Category mix per month | **Stacked bars** (top 5 categories + Other) | Spending page |
| Split by bank / card | **100% stacked bar** (one bar) with legend below | Replaces today's bank donut |
| Net worth over time (Phase 2) | Area line, `--good`/`--bad` fill by sign of period change | |
| Assets vs liabilities (Phase 2) | Diverging horizontal bars | |

### 9.2 Styling rules

- Gridlines: horizontal only, `rgba(255,255,255,0.05)` (light: `rgba(10,10,20,0.06)`); no vertical
  gridlines, no axis border lines.
- Ticks: `micro` 11px, `--text-3`. Y-axis uses compact money (`12,5 jt`), max 5 ticks.
- Lines: 2px, `tension: 0.4` (smooth, like the reference), no point dots; a 6px dot + vertical
  crosshair on hover.
- Bars: `borderRadius: 6`, `maxBarThickness: 28` (web) / `18` (mobile), 4px gaps.
- **Legends:** Chart.js legend off; render an HTML legend (category chips) under the chart so it is
  readable, wraps on mobile and is clickable to toggle a series.
- Tooltip: `--surface-3`, 1px `--border-strong`, `--radius-sm`, title `label`, values `body-strong`
  tabular, category colour square per line.
- Animation: 400ms ease-out on first render only; no animation on period change re-renders (just swap).
- Max **one y-axis** per chart. Two measures → two charts.
- Empty data: keep the axes, show "No spending in this period" centred in `--text-3`.

### 9.3 Mobile charts

- Full card width, height 200px (trend) / auto for ranked bars (32px per row).
- Show at most 6 x-axis labels; abbreviate months ("Jan").
- Touch: tap-and-hold scrubs the crosshair; the value shows in a fixed readout above the chart
  instead of a floating tooltip covered by the finger.
- Ranked bars show top 8 + "Show all categories" link.

### 9.3a Approximated figures

A metric that is an approximation states its method in a one-line footnote under the card, in
`small` `--text-2`: e.g. "Return: modified Dietz — (end − start − flows) ÷ (start + flows ÷ 2)" on
Investment returns, "Other = the remainder, so the bridge always sums" on Home. Never present an
approximation as exact; never hide the method in a tooltip only.

### 9.4 Accessible charts

Every chart card has a "View as table" toggle (icon button `table`) and an `aria-label` sentence
summarising the main finding, e.g. "Spend this month Rp 12,3 jt, up 8% on last month; biggest
category Food & Dining."

---

## 10. Mobile patterns

### 10.1 Thumb-zone layout

Status (read-only) lives at the top; everything you *tap often* — tabs, sheet actions, swipe
targets — lives in the bottom two-thirds. Primary sheet buttons are full-width at the bottom.

### 10.2 Swipe actions on transaction rows

Kept from today (recent work), standardised:

| Gesture | Reveals | Notes |
|---|---|---|
| Swipe left (short) | **Category** · **Split** · **Delete** | 72px each; Delete is `--bad`, rightmost |
| Swipe left (full) | Delete immediately | Then an Undo toast for 5s |
| Swipe right | **Note** (edit note) | Quick annotate |

- A haptic tick (where supported) when crossing the full-swipe threshold.
- Only one row open at a time; scrolling closes open rows.
- Every swipe action is also available from the row's detail sheet (swipes are a shortcut, not the
  only path — needed for accessibility and discoverability).
- First-run hint: the first row peeks open 24px once, with a one-line tip.

### 10.3 Pull to refresh

Pull down on any top-level page to run an incremental Gmail sync. The indicator uses the accent
gradient; success shows "12 new transactions" as a toast; nothing new → "Up to date".

### 10.4 Sheets over pages

Edit, add, split, category picker, period picker, filters and sync status all open as bottom
sheets — the user never loses their scroll position in the list.

### 10.5 Category picker sheet

Search field at top (autofocus off by default on mobile so the keyboard doesn't jump), recent
categories as chips, then the full list with icon squares. Option at the bottom: "Always use this
category for *Merchant*" (writes a rule to Drive, never to code).

### 10.6 Subscriptions review (mobile job)

A card on Overview: "3 recurring charges to review" → full page list. Each row: merchant, average
amount, months seen, last charged, and two buttons: **Keep** / **Flag to cancel**. Flagged items
stay in a "To cancel" group until they stop appearing.

---

## 11. Screen blueprints

Wireframes are structural, not pixel-exact. All numbers are placeholders.

### 11.1 Sign-in

**Web (≥ 1024): split screen**
```
┌──────────────────────────────────┬────────────────────────────────┐
│ ▣ ExpenseTrack                   │                                │
│ (--brand-panel, faint 1px grid)  │   Sign in                      │
│                                  │   Use the Google account that  │
│ Your spending, cards and wealth, │   receives your bank emails.   │
│ in one place.                    │                                │
│                                  │   [ Continue with Google ]     │
│ ✓ Read-only Gmail                │                                │
│ ✓ Private storage in your Drive  │   ▸ Why these permissions?     │
│ ✓ No servers — runs in browser   │   "Google hasn't verified…"    │
│                                  │                                │
│ Private app · your data stays    │                                │
│ in your own Google account       │                                │
└──────────────────────────────────┴────────────────────────────────┘
```
- Left panel 55%, `--brand-panel`, headline 36/44 600 in the dark-panel text colour, trust lines
  `body` with a 16px `check` icon in `--accent-text`.
- Right side `--bg`; content max 360px, vertically centred. The button is primary (`--accent`).
- **Mobile / tablet:** a single column — monogram + wordmark, headline (24px), trust lines, then the
  button full width. The explanation stays collapsible.
- No glow, no animation beyond the standard fade-in.

### 11.2 Spending — one page, two views (merged 2026-11-16)

The owner asked for one spending tab, not two. Daily spending (the v1.1 "statement" layout) and
Spending (was Reporting, §11.3) are now **one page, key `overview`, label "Spending"** everywhere:
sidebar, top bar, document title, phone bar. A two-part segmented control (§8.3 `seg`,
`aria-label="Spending views"`) sits under the page head and the filter row:

**Transactions** (default) | **Insights**

- The page opens on Transactions; leaving the page and coming back returns to Transactions.
- Switching view keeps the period, bank, category and merchant filters: one filter row and one
  period button serve both views, and a category or merchant picked in Insights also filters the
  transactions list.
- The filter row starts with a **Category** button (first, so it is in view on phones, where the
  row scrolls sideways) (chip with a chevron, owner's request
  2026-11-18), so a category can be picked without going to Insights. It opens a menu (a sheet on
  phones): **All categories**, then every category with spend in the period and bank, biggest
  first, each with its count, ticked when active. Picking one adds or removes it; the button reads
  "Category", the one name, or "N categories". Active categories still show as removable chips.
- The page head is the same in both views: greeting line, period button, **Add**, hide amounts,
  **Sync**. On phones the top bar shows the period chip and Add in both views.
- **Every card appears in exactly one view.** Old links to the Spending page (`setTab('spending')`,
  Ask Claude's page `spending`) open this page on Insights.
- Only the visible view's charts are drawn.

| View | Cards, in order |
|---|---|
| Transactions | Summary panel (spent, delta, pace, trend chart) · key-figures strip · **By category** (donut + top-6 list) · phones only: "n recurring charges to review" (opens Insights at the recurring card) · Transactions |
| Insights | 4 KPI cards · Monthly spend + Category mix per month · Month so far · Cash flow (with a wealth snapshot) · Where it went (full list) + Split by bank · Top merchants + Top transfers (phones: one card with a Merchants / Transfers switch) · Recurring charges to review |

#### Transactions view

Question: *"Where do I stand this month, and what did I buy?"* It reads top-down like a
statement: one headline figure with its trend, a strip of supporting figures, then the list.
"Where it went" (short list), "Card status" and the desktop recurring card left this view on
2026-11-16: the first and last live in Insights, card status on Credit cards.

**By category** (owner's request 2026-11-18: "a pie chart of amount per category I can click to
see all the transactions"). One span-12 card between the strip and the list, id `txCatCard`:
a donut per §7 (≤ 6 slices + "Other", 60% cutout, category colours, total in the centre) beside
the top-6 ranked list (the §7 primary breakdown, so the donut is never the only one); stacked on
phones (donut 200 px, list below). Amounts follow the period, bank and merchant filters but not
the category filter, so the whole stays visible: when categories are picked, other slices and rows
dim and the centre shows the picked total ("Selected"). Tapping a slice or a row toggles that
category and scrolls to the Transactions list; "Other" opens the Category menu. The full list
stays on Insights ("Where it went"): this card is the one deliberate overlap with Insights.

**Web (lg)**
```
┌ Sidebar ┐┌────────────────────────────────────────────────────────────────┐
│         ││ Good afternoon                  [This month ▾] [+ Add] [◉] [⟳] │
│         ││ Thursday, 16 October · Synced 2 min ago                         │
│         ││ (bank chips / active filter chips)                              │
│         ││ [ Transactions | Insights ]                                     │
│         ││┌─ Summary panel (12) ──────────┬───────────────────────────────┐│
│         │││ SPENT · THIS MONTH            │ Spend trend      [6 mo|12|All]││
│         │││ Rp 12.345.678 (display)       │                               ││
│         │││ ▼ 8% vs same days last month  │  area chart (accent, 220px)   ││
│         │││ On pace for Rp 18,2 jt        │                               ││
│         │││ ███████░░░ day 16 of 31       │                               ││
│         │││ Daily average · Transactions  │                               ││
│         ││└───────────────────────────────┴───────────────────────────────┘│
│         ││┌─ Statement strip (12): 3 cells split by 1px rules ────────────┐│
│         │││ CARDS OWED      │ AVERAGE PER MONTH │ BIGGEST CATEGORY         ││
│         │││ Rp 8,1 jt       │ Rp 10,9 jt        │ [■] Food & Dining        ││
│         ││└───────────────────────────────────────────────────────────────┘│
│         ││ Transactions (12)                                               │
└─────────┘└────────────────────────────────────────────────────────────────┘
```
- The greeting follows local time (morning before 12:00, afternoon before 18:00, then evening).
  No name.
- Summary panel: one card with one divider. Left: `display` figure (40/44, 600, tabular), delta
  line, pace line, a 6px bar for the share of the month elapsed, and two small facts. Right: the
  trend chart with its range control.
- Statement strip: one card, cells split by 1px `--border` rules, labels uppercase `micro`, values
  `kpi` size, sub-lines `small`. Each cell is a button (cards owed → Credit cards, average →
  the Insights view, biggest category → category filter).
- Transaction rows are quiet (§8.4): no `Statement ✓`, `From statement`, `Excluded` or `In book`
  chips. A row shows `Check` (warn, opens the review card under Credit cards › History) or
  `Draft` (info) only.
- No coloured icon squares on summary figures (v1.1); icons stay in card headers only.

**Mobile**
```
┌─────────────────────────────┐
│ Spending  [This month▾] ● ◉ +│
├─────────────────────────────┤
│ Good afternoon · 16 Oct      │
│ [ Transactions | Insights ]  │
│ ┌ Summary ─────────────────┐│
│ │ SPENT · THIS MONTH        ││
│ │ Rp 12,3 jt   ▼ 8%         ││
│ │ On pace for Rp 18,2 jt    ││
│ │ ███████░░░                ││
│ │ area chart 160px          ││
│ └───────────────────────────┘│
│ ┌ Statement strip (3 rows) ┐│
│ ┌ 3 recurring to review   ›┐│ ← opens Insights at the recurring card
│ Today                -Rp 120rb│
│ [■] Merchant      -Rp 85.000 │
├─────────────────────────────┤
│ Home Spending Cards NetW. More│
└─────────────────────────────┘
```

### 11.3 Spending — Insights view (was the Spending / Reporting page)

The second view of the Spending page (§11.2), under the same page head, filter row and switch.
Question it answers: *"What is driving my spend, and is anything unusual?"*

- **Web:** KPI strip (Total · Avg per month · Avg transaction · Biggest single expense) →
  monthly bars + category stacked bars side by side (6/6) → month so far (when the period is
  this month, this year or all time) → cash flow → ranked categories (full) with drill-down +
  bank split (100% bar) → Top merchants (6) + Top transfers (6) → Recurring charges to review.
- **Mobile:** same order, single column; Top merchants/transfers become a segmented control
  (Merchants | Transfers) in one card to save scroll.
- A link that shows transactions (a top merchant, the biggest single expense, a recurring
  charge) switches to the Transactions view and scrolls to the list.
- **Cash flow (Phase 4, shown once a wealth snapshot exists):** income vs expense per month from
  the book's P&L (bars in `--good` / `--bad`), with the card spend the app sees in Gmail as a
  dashed `--text-3` reference line; four facts above the chart (last month's income, expense,
  saved + rate, and the 12-month savings rate; 2×2 on mobile) and a table view.
- **Drill-down:** clicking a category (bar, chip or legend) filters the whole page — both views —
  to it and shows a removable filter chip under the header ("Food & Dining ✕"). Same pattern for
  merchant.

### 11.4 Credit Cards (was CC Position + Foreign Currency)

Question: *"What do I owe, on which card, and when?"*

```
Credit Cards                       [Card: All ▾]  [This cycle ▾]
[ Current cycle ] [ History ] [ Foreign currency ]      ← segmented sub-tabs

┌ Outstanding ┐┌ Estimated bill ┐┌ Due ──────────┐┌ Paid-through ──────┐
│ Rp 8,1 jt   ││ Rp 7,4 jt      ││ 25 Oct · 6 d  ││ ████████░░ 80%     │
└─────────────┘└────────────────┘└───────────────┘└────────────────────┘
┌ Estimated billing (breakdown) ───────────────────────────────────────┐
┌ Transactions in current balance (N · M excluded) ────────────────────┐
```

- **Card switcher:** "All cards" + each card detected (bank short code + last 4 digits). On mobile
  it is a horizontal scroll of card "tiles" (credit-card shaped, 160×96, subtle `--accent`
  edge on the selected one).
- **History:** paid-through timeline as a vertical list of statement cycles with status badges.
  Below it: one quiet row "Statement matching is on Checks" (opens the Checks page, §11.14), then
  the statement calendar (§8.4 palette) and the statement links (which card an e-mail bank is
  checked against). The review list and the statement-by-statement list lived here until
  2026-11-17; they are on Checks now, so there is one place for matching and History is about
  payments and timing.
- **Foreign currency:** FX rate inputs as an editable list (currency code · rate · last updated),
  then the foreign transactions table with original amount + converted `Rp` amount. This is the
  one place amounts show `IDR`/`USD` codes instead of `Rp`.

### 11.5 Net Worth (Phase 2 — shipped)

Question: *"Am I getting wealthier?"* Data: the monthly `et-wealth/1` snapshot of the accounting
book (spec: `docs/superpowers/specs/2026-10-16-wealth-phases-2-4-design.md`), read-only.

- Page header: title + the source line ("From your accounting book, as of 31 Aug 2026 · imported …").
  Right: **Book | Market** segmented control (Market uses month-end market values recorded at a
  close; where none exist the page says so in an `--info` note and shows book values).
- Summary panel (same pattern as Overview §11.2): eyebrow "Net worth · August 2026", `display`
  figure, change vs the previous month coloured by meaning (up = `--good`), and Assets /
  Liabilities facts; right column: the net-worth area chart with a 12 mo / 24 mo / All control.
- "Assets and liabilities": groups as ranked bars — assets in `--accent`, liabilities in `--bad`,
  one Lucide icon per group (wallet, landmark, trending-up, chart-column, house, receipt;
  arrow-left-right for loans, credit-card for cards). The card ends with the **credit-card
  tie-out**: the book's card account vs the app's Maybank + OCBC CC balances.
- "What changed": the six largest account movements vs the previous month, ▲/▼ with sign,
  coloured by meaning for that side.
- "Allocation": the asset mix as one stacked bar plus a legend with amount and share.
- Before any snapshot: an empty state with **Connect snapshot folder** (desktop Chromium) and
  **Import snapshot file…**.

### 11.6 Accounts (Phase 2 — shipped)

- Filter control: Active · Not declared · All.
- Web: a table (7 cols) grouped by account group with a subtotal row per group — checkbox
  "declared in tax return", name (masked number, currency badge, "Inactive" badge, book value
  when Market view differs), code, balance. The detail panel (5 cols) shows the selected account:
  balance, change vs previous month, a 24-month line chart, the last 12 month-ends and the
  declared checkbox.
- Mobile: the same table; tapping a row opens the detail as a bottom sheet.
- Navigation: sidebar group "Wealth" (Net worth always; Accounts and Month-end once a snapshot
  exists). Mobile bottom bar: Overview · Spending · Cards · Net worth · More (Accounts and
  Month-end under More).

### 11.7 Month-end Close (Phase 3 — shipped)

Question: *"Is this month closed and reconciled?"* The close itself happens **in chat with
Claude**, which reads the books on the user's computer (procedure: `WORKFLOW.md` › Month-end
close). The page shows where each close stands; the app never writes to the books.

- Header: title + "the close itself happens in chat with Claude"; a segmented picker when there is
  more than one close.
- Status card: close label, "Books through …", status badge (Open · Needs entries · Closed with a
  `lock` icon) and the stepper (§8.10): **1 Positions → 2 Differences → 3 Journal entries →
  4 Re-check → 5 Closed**, each with a one-line hint ("1 to resolve", "1 of 2 posted"). Done =
  `--good` check, current = `--accent` ring, a step needing attention = `--warn`.
- Positions vs books: Books · Your figure · Difference; rows with a difference get a `--warn-soft`
  background, matches say "Match" in `--good`.
- Journal entries: one bordered block per entry (id badge, memo, **Copy** — tab-separated text for
  pasting — and a **Posted in Accurate** checkbox saved to Drive), lines table with a total row and
  an "Unbalanced" badge if debits ≠ credits. Posted entries fade to 60%.
- Re-check: one sentence — waiting for the book to reach the month, or differences left, or "Books
  match every position".
- Mobile: the stepper turns vertical; tables scroll inside their card with amounts kept on one
  line.

**In-app close (added 2026-11-02).** The user fills in the close on this page instead of in chat.
The header button **Start <Month YYYY> close** opens the latest finished month; a close that came
from chat offers **Fill in positions here**. Data lives only in the Drive file
(`STATE.monthEnd`, `STATE.monthEndCfg`); the code names no account.
- **Your positions** card replaces "Positions vs books" for these closes. Rows grouped like Net
  worth: Account · Book (latest book month on or before the close) · Your figure · Difference.
  - Under each input, a source badge (**Statement 31 Oct** in accent, **Kept**, **Typed**) and
    ghost buttons: **Statement <date>: <amount>** when a matched statement differs, **Same as
    <last month>** (previous in-app close, else the book).
  - A statement dated the month-end fills empty rows (on start and via **Fill from statements**);
    an older one is only offered. **Keep empty rows as last month** fills the rest.
  - Investments get a second input, **Mkt** (market value, never journaled; the Market view on
    Net worth reads it). Foreign-currency accounts take amount × rate; the rupiah result shows
    below, and a missing rate shows a `--warn` "Needs a rate" badge.
  - Empty inputs have a dashed border. Typing updates the difference, badges, stepper and journal
    in place, so the cursor never jumps.
  - A collapsible **Statements matched to book accounts** list (last four digits + currency match
    automatically; cards add up into the one card account; "Not in the book" is a choice).
  - Info banner when the book lags the close month.
- **Suggested journal** card: one voucher dated the month-end, rendered like a journal entry
  (id **J**, Copy, Posted in Accurate). Lines: each account's difference, then statement activity
  since the book's month-end grouped by type to the chosen counter-accounts, then the remainder to
  the difference account. Foreign-currency accounts appear in a separate **FX** block to post by
  hand. Primary button **Download for Accurate import** (disabled with the reason in `--bad` help
  text until every row is filled, a difference account is chosen, and no earlier close is still
  waiting for the book). After a download, a note gives the file name and the next step.
  Collapsible **Counter-accounts** (open until a difference account is chosen).
- Phone: position rows become stacked blocks (account, then Book and Difference side by side with
  small uppercase labels, then the inputs); card tools wrap under the title; selects go full width.
- **Download Excel / Upload Excel** (positions card tools): one row per account; editable columns
  blue. Upload never applies directly: a sheet lists each change (Now → From Excel) and the rows it
  couldn't read, and **Apply n changes** writes them (source badge **Excel**). A file for another
  month or book is refused with a toast.
- Typed income after the book's month shows under the Book figure as "+ Rp x typed income"; the
  difference is against book + typed income.

**v1.3 — simpler month-end (2026-11-06).** For a non-accountant owner; supersedes the bullets above
where they differ. Data and logic are unchanged.
- Header description: "Check your balances against your book once a month." The close picker
  stays in the header (a select on phones when there are more than three closes).
- **Status card** is the one place that says where you are: title "<Month YYYY> close", status
  badge, and a **three-step** stepper — **1 Enter balances** ("4 of 7 entered") → **2 Post the
  entry** ("Ready" / "Posted" / "1 of 2 posted") → **3 Book matches** ("When your book reaches
  Oct" / "Matches" / "2 differences left"). A chat close maps onto the same three steps. Under the
  stepper, one `summary-line` with the next thing to do and, when there is one, a single secondary
  button that takes you there (**Show empty rows** sets the To fill filter, **Go to the entry**
  scrolls to card 2); the page's one primary stays **Post to book** (or **Start …** in the header).
  The separate Re-check card is gone; its sentence is this line. On phones the stepper stays
  horizontal and compact.
- **"1 · Your balances"** card: two header tools only — secondary **Fill empty rows** (a menu:
  "From statements dated <day> (n)" and "Same as last month"; nothing fills without choosing) and an
  icon **More** menu (Download Excel, Upload Excel, Add account, Match statements to accounts). Above
  the rows, filter chips **All n · To fill n · Differences n**. Columns: Account · In your book
  (<Mon>) · Your figure · Difference. The book-lag banner is one short line ("Your book runs to
  Aug 2026, so differences include Sep and Oct."). The statement matching list opens as a sheet
  from More.
- **"2 · Post the entry"** card (was Suggested journal): subtitle "What changes in your book so it
  matches your balances". While no difference account is chosen, one inline question "Where should
  differences the statements don't explain go?"; the other category accounts live in an **Entry
  settings** sheet, remembered for every close (an item in the card's More menu with the own book;
  a gear icon button without it). With the app's own book set up,
  the one primary is **Post to book**; **Download for Accurate import** moves into the card's
  **More** menu, and the import steps after a download sit in a collapsed "How to import into
  Accurate". Without the own book, the download stays the primary button.
- Wording: "balances" not "positions", "entry" not "voucher/journal", "difference" stays.

### 11.7a Accounts added in the app (shipped 2026-11-03)

- **Add account** on Accounts (page header; a small button in the filter row on phones) and in the
  month-end positions card tools. Form: name, kind, group, "Put it next to" (proposes the first
  free code after it), code, currency, investment.
- Until the snapshot carries the code, the account shows everywhere with a `--warn` badge
  **Not in Accurate yet**, and a **Create in Accurate** card (code, name, type as its sibling,
  parent, currency; Copy) sits above the accounts table and on Month-end. Rows open the edit form.

### 11.9 Income (shipped 2026-11-03)

Question: *"Has my income gone into the book?"*
- Page head: title, one-line description, primary **Add income** (phones: a small primary button
  beside the month picker, because the page head is hidden).
- Month picker (segmented, last six months with income plus the current one; an **Earlier…** select
  for older months), then three KPI cards:
  month total, **To export**, **Posted in Accurate**.
- **Receipts** card: Date · From · Into · Income account · Amount · Status · Posted tick. Status is
  a badge (**To export**, **Saved** in accent, **Posted** in good) plus a ghost **Statement <date>**
  chip when it matched a statement line (click to unmatch). When the app can't tell whether the snapshot already
  holds a posted receipt, a `--warn` badge **In this snapshot?** with **Yes** / **No** buttons. Card tool: primary **Download for
  Accurate import** ("(n new)" when part of the month is saved; **Download again** asks first).
- After a download, the same next-step note as month-end. A `--warn` banner names any account in
  the month that isn't in Accurate yet.

#### 11.9a Posting to the app's own book (v3, 2026-11-04)

Once the book is seeded, Month-end and Income gain a primary **Post to book** action and the Accurate
download turns secondary, labelled **(optional)**.
- Month-end journal card: primary **Post to book**; after posting the entry shows a `good` badge
  **Posted to your book**, a ghost **View voucher** (opens Journals on that date) and no tick. If a
  figure changes, an info banner and a primary **Update posted entry**. Foreign-currency lines show
  "USD 100 at 16.350" under their memo and are part of the same voucher.
- Income: the Status badge reads **To post** / **Posted** + "in your book" / **In your book** + "from
  Accurate"; the last column is a small secondary **Post** button instead of the tick; KPIs **To post**
  and **In your book**; card tool primary **Post all to-post receipts (n)** (disabled when none).
- Backup (Settings > Data): setting rows **Full backup** (secondary **Download full backup**, with the
  last-backup age) and **Restore from backup...** (ghost). A restore ends in a sheet that says what was
  added. The monthly reminder is a quiet `info` banner with **Back up now** and a ghost **Remind me in
  7 days** (banners take an optional second ghost action).

### 11.8 Cash Movements (shipped 2026-10-22)

Question: *"Where did my money come from and where did it go?"*

**Data.** The `et-cash/1` file is built on the user's computer from bank and card statements by the
`Bank Statements` pipeline:
- Each statement is checked against its own printed totals.
- Every transaction is classed into a type in one of four groups: **Money in**, **Money out**,
  **Investments** (RDN) or **Internal moves** (card payments, transfers between own accounts).
- The file is imported from the same snapshot folder as the wealth data, or by Import file, and kept
  in the Drive file.
- The app never edits amounts. The only thing the user saves is a type change: per transaction, or
  per payer/payee as a rule.

**Header.** Title plus the source line ("From your bank and card statements, as of … · imported …").
On the right, a month stepper (‹ Month YYYY ›), which moves below the header on mobile, and the
hide-amounts button. If a statement for the month doesn't tie, an `--info` note appears above the
summary.

**Summary panel** (pattern §11.2):
- Eyebrow "Net · Month"; `display` net in `--good`/`--bad` with its sign; one line explaining that
  internal moves are left out.
- Four facts: Money in and Money out, each with ▲/▼ vs the previous month coloured by consequence
  (§5.3), plus Internal moves and Into investments.
- Right column: a 12-month in/out bar chart with a net line, a "View as table" toggle, and an HTML
  legend. Clicking a month selects it.

**"Where it came from" / "Where it went"** (span-6 each):
- Ranked bars per type; money in uses `--good`, money out uses `--bad`.
- The **Spending** row expands into the app's own categories (§5.4 colours), using `categorize()` and
  the private rules.
- Refunds are taken off the outflow and noted under the list.
- "Largest payers" lists named senders of transfers only.
- Clicking any row filters the transaction list to that type.

**Accounts and cards.** A list of every account and card with activity or a statement in the month:
- In / Out for the month;
- Closing balance, or "Owed" / "In credit" for a card, with the statement date;
- a **Ties** (`--good`) or **Doesn't tie** (`--bad`) badge.

Foreign-currency pockets show in their own currency and are never added to Rupiah totals.

**Transactions:**
- Controls: a segmented filter (All · Money in · Money out · Internal · Investments) that scrolls
  sideways on narrow screens, plus an account select and search. A removable type chip appears after
  a ranked-row click.
- Rows are grouped by day. The day total is the net of non-internal moves and is hidden when zero.
- Rows use their own `.cm-row` class (never `.tx-row`, whose swipe handlers belong to Spending): type
  icon, payer or description, then type · account · ↔ the matched leg · "changed by you".
- Amounts: `+Rp` in `--good`; `−Rp`; internal moves muted.
- 50 rows, then "Show more".
- Tapping a row opens the **Transaction type** sheet:
  - amount, date, account, full description and the matched leg;
  - a radio list grouped by the four groups, with the automatic type marked;
  - "Apply to all N transactions from …" when the payer recurs;
  - **Back to automatic** and **Save**;
  - a toast with Undo confirms the change.

**Empty state** (before any file): the page is always in the navigation, like Net Worth, so the user can
find the connect step.
- No folder connected: Connect snapshot folder · Import file….
- Folder connected but no `cash-movements.json` read yet: **Check folder now** · Import file….

### 11.10 Books (v2, 2026-11-03)

Question: *"What does the book say, and does it tie?"* Six pages under the Books group, all from
the imported `books.json`; each shows its own import step until a file exists.

- **One shared month-end picker** in the page header (§3.4) drives Chart of accounts, Balance
  sheet, Income statement and Trial balance, and is remembered across them. General ledger and
  Journals take a date range instead.
- **Natural sign:** every account shows its natural sign — assets and expenses debit-positive;
  liabilities, equity and income credit-positive — and each card's sub-title says which side is
  positive ("liabilities and equity shown credit-positive"), so a negative figure is never ambiguous.
  The balance sheet carries earlier years' results as "earnings from earlier years" and the year to
  date as "current-year earnings", so it always balances.
- Tables follow the statement-table rules (§8.8): section headings, bold parent subtotals, 16px
  indent per level, a rule on totals, a double rule on the grand total.
- **Phones:** every Books table switches to the one-column `.rows` list; the voucher detail opens
  as a sheet.
- **Ledger links** everywhere (§8.8); Accounts rows get a "Ledger" link (hook `accountsExtraCol`).
- Trial balance shows `Balanced` (good) / `Unbalanced` (bad); a tie difference against the
  snapshot shows `Check` (bad) on that account.
- **Sides differ from Home:** Home and the SPT pack put an account on the side its balance sits on
  (a card kept under Bank is a debt, an asset in credit a liability); the Balance sheet keeps the
  book's account types. When they differ for the month, one `help` line under the totals says how
  many accounts Home shows on the other side and names them (masked names from the data).
- Exports: Balance sheet, Income statement and Trial balance download Excel with the as-of date in
  the title; Journals (the filtered set, one row per line) and General ledger (the account and
  range shown) too. File names carry the period, never an account name.
- **Chart of accounts (v1.3, 2026-11-06)** — written for a non-accountant:
  - Header: description "Every account in your book. Tap one to see its entries."; secondary
    **Add account** (the §11.7a form) when the wealth snapshot exists. The source line moves to a
    `help` footnote under the table.
  - A **summary strip** (§11.2 pattern) of five cells: **Own** (assets), **Owe** (liabilities),
    **Equity**, **Earned** and **Spent** (income and expenses, year to date). Each cell is a
    toggle button that shows only that section; pressing it again shows all. Phones: two columns.
  - Control bar: month picker, search, and a check "Show n hidden" (inactive and suspended).
  - Table: Account · Amount. No Type column (the book's type is the row's tooltip). Each section
    heading says what its figures mean ("Assets · balance on 31 Oct 2026", "Income · Jan – Oct
    2026"). Parent rows carry a chevron button that folds their children; the card header has a
    ghost **Collapse all / Expand all**. Default open; folds are a per-device convenience. Search
    and the section filter always show their matches.
  - The jargon sub-title is replaced by a plain footnote: "Each amount reads the normal way: what
    you own, owe, earned or spent shows positive. A minus means the opposite, e.g. an overdrawn
    account." On phones the code sits under the name.
- **v3 — the app's own book (2026-11-04).** Once the book is set up, Books pages say "Your own
  book" instead of "read-only", and:
  - **New entry** is the Journals header's primary button; Home's header has a secondary
    **Tell me what happened** (sparkles icon). Both open the **draft form** below.
  - **Draft form** (wide sheet / phone bottom sheet): optional "Tell me what happened" box with a
    secondary **Draft with Claude** and a `help` line saying what is sent; a note strip
    (info / warn / bad) for status and errors; date + description; one block per line — account
    (text field with a searchable list; the account name, or "Not in your book" in `--bad`, under
    it), Debit and Credit (`Rp` prefix, numeric keypad, thousands separators), memo, and a globe
    icon button that opens the foreign-currency row (currency · foreign amount · rate · "= Rp x");
    **Add line**; a totals row (Debits · Credits · `Balanced` good / `Off by Rp x` bad); the live
    checks as `help err` lines (or one good line "Ready to post"). Footer: Cancel · primary
    **Post** (**Save changes** when editing), disabled while any check fails. Without a key,
    offline or on an API error the same form opens empty with a note saying what happened and to
    fill it in by hand — never a dead end.
  - **AI drafts (v3.1, several entries per sentence):** one bordered card per drafted entry,
    numbered (accent circle) "Entry 1 of 2" with an `AI` accent badge and an **Include** check on
    the right; under it the date · description, then **the entry as a journal** (2026-11-06,
    owner's ask: read the journal, not boxes): a `table.data` with debit lines first ("Dr", code,
    account name) and credit lines indented 40px ("Cr"), Debit and Credit columns (one Amount
    column below 768px), and a `merchant-sub` line per row with the kind in plain words
    ("Asset · goes up"), the memo, the currency badge and, for an amount from a bank or card
    statement, the landmark icon "from <statement name> statement <8 Oct>"; a Total row with
    `Balanced` / `Off by`; the checks. The card's foot has ghost **Edit** (opens the form above for
    that card, with the same journal live under it; the button becomes **Done editing**), ghost
    **Remove** and secondary **Post**. A card that fails the checks after a draft opens in Edit.
    The manual form shows the same live journal under its lines ("The journal this makes"). A card whose statement line is already
    used by a posted voucher shows a warn note "Already in your book…" and starts unticked (the
    card dims); so does a card citing the same statement line as an earlier card ("Same bank line
    as entry 1…"). Under the cards: the proposed new accounts (editable code · name · kind · currency
    · parent, **Add**), "Claude assumed", "Claude asks" with an answer field per question, an
    "Anything else to add or correct?" box and a secondary **Answer & redraft**. Posted cards leave
    the list and a good note "Posted from this prompt: …" sums them up; a refused post part way
    through Post all keeps the sheet open with a bad note "k posted, 1 failed: …". Footer: Cancel · primary
    **Post all (n)**, n = ticked entries, disabled unless every ticked entry passes. No entries
    (only questions) → the questions, the answer box and a ghost **Fill one in by hand instead**.
    The help line under **Draft with Claude** and the Settings › AI note both say what is sent:
    chart of accounts, account balances, open receivables and payables, the last 60 days of
    statement lines and the sentence.
  - Vouchers posted together from one sentence carry an accent badge "AI · 1 of 2" **in the
    voucher panel** (not on the Journals row since 2026-11-16, §8.4); the panel also adds
    "Entry 1 of 2 from one prompt: …" with links to the others.
  - **Edit** adds a required "Why the change" field; an Accurate voucher gets a warn note "your
    book differs from Accurate from now on". **Void** is a small sheet with a required reason and a
    destructive **Void voucher** button (the one confirm-style step: voiding is permanent in the
    record, though nothing is deleted). Journals gets a "Show void (n)" check listing void vouchers.
  - **History list** under the voucher lines: newest first, one row per change — title
    "Changed / Voided / Accurate's version taken · <why>", sub-line "By you · <when>", and a
    `<details>` "Before: <date> · <total>" with the earlier lines; the last row says how it was
    created (with the owner's sentence for an AI entry).

### 11.10b Books v4 — the ERP's books (2026-11-11)

Question: *"What do my journals say, and is the book closed and sound?"* Since v4, Books copies the
owner's ERP. Posted journals are the only source of every figure, and the reports work
by date, not by month-end. Where this section and §11.10 disagree, this section wins. In
particular:
- the shared month-end picker, the tree tables with parent subtotals and the Balance sheet's
  Market view are gone;
- the draft form, AI cards, Edit, Void and History of §11.10 v3 stay.

**Filter bar** (every Books page). One control row (§8.6 spacing) with:
- **Search:** it runs 250 ms after typing stops.
- **Native fields:** status, account, kind and dates.
- **Preset chips:**
  - ranges: Today · This month · Last month · This year;
  - an as-of date: Today · End of last month · End of last year.

  A preset applies at once and shows `aria-pressed`. Typed dates wait for the secondary **Show**
  button.
- **An inverted range** shows a `help err` line, and **Show** is disabled.
- **Removable chips:** each active filter appears under the bar as a `chip` with a close icon
  ("Status: Draft ×"). With two or more, a ghost **Clear all filters** follows.
- **Paging:** any change returns to page 1, at 50 rows per page.
- **Phones:** the presets scroll sideways inside the bar, never the page.

**Sortable headers.** Each is a `<th aria-sort>` with a button.
- Dates and amounts sort descending first; text sorts ascending.
- A third click returns to the default (date, newest first).
- Arrow icon: 16px, `--ink-3`, or `--accent` when active.

**Compare with** (superseded 2026-12-10 by the column-header pickers of §11.10e). A select in the bar:
**Off** (the default) · Previous period · Same period last year · Custom (two date fields).
- On web, each amount gains a muted second column and a **Change** column.
  - The change shows the amount and the %. Use `--good` / `--bad` only where up is clearly
    better: income up, expenses down, net worth up.
  - The % shows "—" when the earlier figure is 0.
- Below 768px there is one amount column, with the compared figure and the change in a
  `merchant-sub` line under it.
- Exports carry both columns.

**Status lines** use the `bk-check` row pattern (§11.10):
- **Trial balance:** "Debits and credits balance" and "Opening balances balance".
- **Balance sheet:** "Balanced".
- Each is `good` or `bad`.

**Journals:**
- **Columns:** Number (tabular, `--ink-2`; "(draft)" in italics) · Date · Description · Kind ·
  Amount (Σ debits). The row is quiet (§8.4, 2026-11-16):
  - **Kind** is small grey text (Manual · AI · Month-end · Income · Opening · Spending ·
    Year-end · From Accurate), not a chip. The column header reads "Kind".
  - A **status chip only for Draft (`info`) and Void (`neutral`, struck through)**, beside the
    kind. Posted is the normal state and shows nothing.
  - The description has no sub-line: the line count, the Accurate reference number and the
    "AI · n of m" chip are not on the row.
  - The **voucher panel** (and the phone sheet) keeps all of it: date · Accurate reference ·
    "n lines" on the eyebrow line, then the Kind badge, the Status badge (Posted `good` included)
    and the "AI · n of m" badge.
- **Filters:** search (number or description) · Status (All · Draft · Posted · Void) · Kind ·
  Account · dates.
- **Header:** primary **New journal**, secondary **Download Excel** (the filtered list).
- **Empty:**
  - "No journals match" with **Clear all filters**;
  - with no filters, "No journals yet" with **New journal**.

**Journal editor.** The §11.10 draft form becomes the one editor.
- **Footer by state:**
  - **Draft:** ghost **Delete draft** · secondary **Save draft** · primary **Post**.
  - **Posted:** ghost **Copy** · ghost **Void** · secondary **Edit**.
- **Rules:**
  - **Save draft** needs two filled lines and may be unbalanced. **Post** needs a balanced entry
    with a non-zero total.
  - A warn strip "Dated more than 7 days ago" shows when the date is that far back; it never
    blocks.
  - Post confirms in place, in a `bk-check` row with the date, the total and "It gets the next
    journal number".
  - After posting, a good toast says "Posted as JV/2026/00042".
  - In a closed or locked month, the form is read-only with a lock note: "October 2026 is closed.
    Reopen it in Periods to change entries." **Periods** is a link.
- **Shortcuts:** Ctrl+S saves the draft and Ctrl+Enter posts.

**Chart of accounts** (supersedes the v1.3 table; the summary strip stays):
- **One table, sorted by code:**
  - columns: Code · Name · Type · Postable ✓ · Archived ✓ · actions (ghost icon buttons Edit ·
    Archive · History, 36px);
  - the name is indented 20px per level, and headers are semibold;
  - the amount at the chosen as-of date sits between Type and Postable.
- **Above the table:** search (code or name), a "Show archived" check and the as-of presets.
- **Header:** secondary **New account** and **Download Excel**.
- **Archive** asks inline, in a `bk-check` row. A refusal names the reason (still has a balance,
  has accounts under it, or is your Retained earnings account).
- **The account form:**
  - code and type can be set only when the account is created;
  - the parent list holds the same type only;
  - a Postable check: an account that already has entries can't become a header.
- **Phones:** a `.rows` list with the code under the name and the actions in a ⋯ menu.

**General ledger** (layout superseded by §11.10e):
- **Filters:** dates plus an account (All accounts, or one postable account).
- **One card per account,** titled `code · name`.
- **Table:** an **Opening** row, then Date · Number (opens the journal) · Description · Debit ·
  Credit · Running.
- **Footer:** "Closing", total debit, total credit and the closing balance (tabular, semibold).
- Accounts with no opening and no entries are left out.
- **Phones:** one `.rows` item per entry, showing the running balance.

**Trial balance** (layout superseded by §11.10e):
- **Filter:** dates (default 1 Jan – today).
- **Table:** Code · Name · Opening · Debit · Credit · Closing, with a total row and its double
  rule.
- **Drill:** a row opens its account ledger in a sheet (Opening row, then the entries).
- Zero accounts that can take entries are shown, muted.

**Income statement** (layout superseded by §11.10e):
- **Filter:** dates.
- **Two cards:**
  - **Income** and **Expenses**, each a flat table: Code · Name (link to its ledger for the same
    range) · Amount, then its total.
  - Then a **Net profit** row, or **Net loss** in `--bad` shown positive.
- Year-end closing journals never count here.

**Balance sheet** (layout superseded by §11.10e):
- **Filter:** an as-of date.
- **Web:** two columns. Assets on the left; on the right, Liabilities, Equity, then **Total
  liabilities and equity**.
- **Rows:** flat, Code · Name (ledger link) · Amount.
- **Equity** ends with two lines:
  - "Unclosed prior-year earnings" (only when not 0);
  - "Current-year earnings".
  A loss is relabelled "… loss", positive, in `--bad`.
- **Phones:** one column.

**Periods** (new page, Books group, icon `calendar-check`):
- A year stepper, then 12 month rows: Month · Dates · State badge (Open `neutral`, Closed `info`,
  Locked `good` with a lock icon) · Closed on · actions.
- **Actions by state:**
  - Open: **Close month**.
  - Closed: **Reopen** and **Lock**.
  - Locked: **Unlock**.
  - The order rules disable the others, each with a tooltip saying why.
- December's row says "· year end".
- **The close sheet:**
  - The checklist, as `bk-check` rows: previous month closed · no drafts in the month · trial
    balance balances · opening balances balance.
  - A reason box appears only when drafts exist.
  - **Close month** is disabled while a blocking check fails.
  - December adds "This makes the year-end entry: every income and expense account is moved into
    Retained earnings." It links "View year-end entry" afterwards.
- **Reopen and Unlock** ask for a reason. Reopening December says that its year-end entry will
  be voided.
- **Retained earnings account:** a select in the card header (equity accounts that can take
  entries). It is required before the first December close.

**Audit trail** (new page, Books group, icon `history`):
- **Filters:** search · What (Journals · Accounts · Periods · Chart) · dates.
- **Columns:** When · What · Item (a journal number, account code or month) · Action · Why ·
  a ghost **View** that opens a sheet with the before / after details (the changed fields
  highlighted).
- 50 per page. Newest first.

**Settings › Your book (v4):**
- **Start my book:** the standard chart, plus an optional opening balances journal.
- **Move to the ERP chart** (once; see §11.10c).
- **Drafts from Accurate (n):** the list links to Journals, filtered to Status Draft · Kind From
  Accurate.
- The old review list (Add · Take Accurate's version · Dismiss) is gone.

### 11.10d Books v4.1 (2026-11-13)

Where this section and §11.10b, §11.6 or §11.7 disagree, this section wins.

**Chart of accounts: headers vs accounts.** Three visibly different row kinds:
- **Class header** (1000 Assets … 9000 Income tax): a full-width band.
  - Background `--surface-2`, with a 3px left rule in `--accent`.
  - The label is semibold 13px uppercase with 0.04em tracking; the class total is semibold and
    tabular.
  - Height 44px.
- **Group header** (1100, 1120 …): semibold 14px with the total.
- **Postable account:**
  - regular 14px, indented 20px per level;
  - a 1px `--line` guide on the left of each nesting level;
  - the code in `--ink-3` tabular.
- **Folding:**
  - Every header has a 16px chevron button (36px hit area, `aria-expanded`); folded, it shows
    the header's total.
  - The card header holds ghost **Collapse all** / **Expand all**. The fold state is a per-device
    convenience in localStorage.
  - Search and the filters always show their matches, unfolding as needed.
- **Hidden accounts:** suspended (and archived) accounts are hidden. One check "Show hidden (n)"
  brings them back, muted, with a Suspended or Archived badge.
- **Merged from Wealth › Accounts** (that page is gone; links to it open the chart):
  - **Filters:** a chip group All · Own & owe · Not reported (§11.10e).
  - **Value:** a Book / Market switch when market values exist.
  - **Reported:** on balance-sheet accounts, a column of 20px check boxes ("Reported in your tax
    return"). Ticked unless the owner unticks it (§11.10e).
  - **Account detail:** tapping a row opens it as the right-hand panel on web (span-5) or a sheet
    on phones. It shows the value, the change vs last month, the 12-month chart, month-end
    balances, the Reported tick, the next statement, and buttons **Open ledger** and **Edit**.
- **Phones:** class bands stay full width; Reported and Type sit in the row's sub-line.

**Spending → journal** (Spending transactions list, Credit cards rows, Cash movements spend lines):
- **Each row:** a ghost icon button `file-plus` labelled "To journal" (36px; a text button in the
  row's detail sheet on phones).
- **Converted rows:** a row whose journal is still a draft shows an `info` "Draft" badge. A row
  whose journal is posted shows no badge (§8.4, 2026-11-16; it was `good` "In book"). Either way
  the button is gone, and the row can't be selected.
- **Bulk:**
  - a **Select** toggle in the list's card header shows tick boxes;
  - a sticky footer bar: "n selected · Rp total", ghost **Cancel**, primary **Make n draft
    journals**;
  - after it, a good toast "n drafts made · Review in Journals" with a link to Journals filtered
    to Draft · Spending.
- **Category → account sheet:** it appears once per unmapped category. It lists each category with
  an account picker, the suggested 6xxx account preselected, and "Remembered for next time".
  Transfer and E-wallet rows pick their target account (a bank or e-wallet asset) instead of an
  expense.
- **Skipped rows:** a row whose card or bank has no account in the book is skipped, with a warn
  note "n skipped: no book account for <card>. Map it in Month-end › More › Statement accounts".

**Journal editor: grid like Accurate Online** (supersedes the block form of §11.10 and §11.10b;
footers and rules unchanged):
- **Header row:**
  - Date (date input);
  - Number (read-only: "Given when posted", or the JV number);
  - Description (full width on phones).
- **Grid:** a `table.data.en-grid` with the columns # (muted) · Account · Memo · Debit · Credit
  · ✕.
  - The account cell is a combobox: type a code or name, ↑↓ to move, Enter to pick. Under it, in
    `merchant-sub`, the picked account's name and kind in plain words ("Asset · goes up"). An
    unknown account shows "Not in your book" in `--bad`.
  - Debit and Credit are right-aligned tabular inputs with thousands separators. Typing in one
    clears the other.
  - The foreign-currency `globe` icon sits in the ✕ cell and opens an inline sub-row.
- **Keys:**
  - Tab moves cell to cell; Tab from the last cell of the last row adds a row.
  - A blank last row is always offered and ignored when saving.
  - Ctrl+S saves the draft; Ctrl+Enter posts.
- **Footer row:**
  - Total debit · Total credit · Difference (`Balanced` good / `Off by Rp x` bad);
  - a ghost **Balance** button that puts the difference on the focused line, or the last line.
- **Phones (< 768px):** each line is a compact card: account on the first row; memo; Debit |
  Credit side by side.
- **AI drafts:** the cards use the same grid when edited. "The entry as a journal" read view
  stays.

**Month-end: one flow** (supersedes §11.7's page layout; the figures and rules stay):
- **Header:** the month picker, the status badge (Open · Entry posted · Closed) and ⋯ **More**
  (Statement accounts mapping · Entry settings · Excel download/upload · Download for Accurate ·
  Add account).
- **Three numbered step cards** (accent circles 1 · 2 · 3, a `square-check` icon when done, the
  current one open, done ones folded to one summary line):
  1. **Check balances.**
     - One row per account: Account · Book · Your figure (input, prefilled from the statement
       with the landmark icon, or "same as last month") · Difference.
     - Chips To fill · Differences · All.
     - One primary **Fill from statements**.
  2. **Post the differences.**
     - The journal table (debit lines first), the inline counter-account question the first
       time, and the total.
     - Primary **Post** (or **Update posted entry**).
     - When there is nothing to post: "No differences: nothing to post".
  3. **Close the month.**
     - The Periods checklist as `bk-check` rows, plus a reason box only when drafts exist.
     - Primary **Close <month>**.
     - Once closed: the good badge "Closed on <date>", ghost **Reopen in Periods**, and the next
       month's secondary **Start <month>**.
- **Old chat closes** stay read-only cards below.

### 11.10e Statements in EO Ledger's layout, Reported tick, Reported CALS (2026-12-10)

Owner, 2026-12-10: "Statement look more similar to EO Ledger, the way it is shown is better",
for every statement, date comparison and the ledger, keeping ExpenseTrack's colours and look.
The model is the owner's EO Ledger dashboard; only its layout is taken. Tokens, type, cards,
`table.data`, chips, sheets and phone patterns stay as in §5–§10.

**One table per statement.** Balance sheet, Income statement and Trial balance are each one
`card flush span-12` with one `table.data`. The two-card layouts of §11.10b are gone.
- **First column "Account":** code and name in one cell (`bk-code` before the name). Chart
  groups (the header accounts of the chart, or one band per type while the chart is not on the
  ERP structure) are rows with a fold chevron (`bk-fold`, as in the chart of accounts) and their
  own totals. Accounts sit under them, indented 20px per level. Section rows (Assets,
  Liabilities, Equity / Income, Expenses) are `bk-sec`; subtotals `bk-tot`; grand totals
  `bk-grand`. Folds are remembered per device with the chart's fold set.
- **Amount columns always come in a pair plus Change.** Balance sheet: Start · End · Change.
  Income statement: Period · Comparison · Change. Trial balance: Opening · Debit · Credit ·
  Closing · Comparison closing · Change. Change shows the amount and the % per §11.10b, coloured
  only where up is clearly better.
- **Dates are picked from the column headers.** Each amount header is a button (label, a small
  sub-label such as "start" / "end" / "period" / "same period last year", and a ▾). It opens a
  popover (desktop) or a sheet (phone) with the quick picks (Today, End of last month, End of last
  year / This month, Last month, This year), a date field (a range for period columns), and for a
  comparison column "Same period last year" and "Previous period". The filter bar of these pages
  keeps only search, the hidden toggle and Download Excel; the Compare select and date fields
  leave it. Under each table a `help` line: "Click a column header to change its dates. Click a
  figure for its ledger."
- **Every figure opens the General ledger** for the column's dates: an account's figure opens that
  account; a group or section total opens the ledger filtered to the accounts under it, with a
  removable chip naming the group.
- **Check row at the foot**, `bk-grand` style: "Check: assets − liabilities − equity" (Balance
  sheet), "Check: debits − credits" and "Openings net to" (Trial balance), with `0 ✓` in `--good`
  or the amount it is off by in `--bad`. The status lines of §11.10b go.
- **Defaults:** Balance sheet end = today, start = the end of the month before; Income statement
  = this year vs the same period last year; Trial balance = this year vs the same period last year.
- **Phones (< 768px):** unchanged pattern. One amount column (the later one) with the earlier
  figure and the change in a `merchant-sub` line; Debit/Credit move into the sub-line; the
  header pickers sit as two chips above the table ("Start: 30 Nov 2026 ▾", "End: Today ▾").
- **Exports** carry the same columns, groups included as rows.

**General ledger, one table.** Like EO's Account tab.
- The page head shows "General ledger" (or the group's or account's name), the date range and the
  number of accounts with entries, with **Total debit** and **Total credit** as two small figures.
- One `table.data`: Date · Description · Number (opens the journal) · Debit · Credit · Balance.
  Per account: a heading row (`bk-sec`) "code name · opening" with the opening balance, its lines
  with the running balance, then a closing row with the debit and credit totals and the closing
  balance (tabular, semibold).
- Filters: the account picker (All accounts or one account), the date range (column-header style
  is not used here; the range chips and date fields stay in the bar), search (description, number
  or amount; with a search on, running balances are hidden and the count says so).
- 300 lines at a time, "Show 300 more".
- Phones: one `.rows` item per line, the account heading rows kept.

**Reported tick.** The chart's "Declared" tick is renamed **Reported** ("Reported in your tax
return (SPT)"). An account counts as reported unless the owner unticks it; the stored value is
written only when clicked. The filter chip "Not declared" becomes "Not reported". The SPT pack and
Ask Claude use the same wording.

**Reported CALS** (new page, Books group, after Balance sheet, icon `scale`, key `cals`).
Question: *"Do my reported assets move the way my reported income says they should?"*
- **Table** (one card, the statement rules above): Description · Start · End · Change.
  Assets (reported), grouped by chart group → **Total reported assets**; Liabilities (reported)
  → total; Equity accounts, "Unclosed prior-year earnings", "Current-year earnings" → **Total
  equity**; **Total liabilities and equity**. Footer: "Not-reported assets", "Not-reported
  liabilities", then the check row "Check: all assets − all liabilities − equity" `0 ✓`.
  Both headers open the date picker; any day may be picked. Default start 31 Dec last year, end
  today.
- **Calculation card** (replaced 2026-12-21 by §11.10h; kept here as history) (`card span-12`, a two-column `table.data calc`):
  Saldo awal (reported assets at start) · + Pendapatan (all income in the period) · − Biaya Hidup
  (the owner's figure for the end date's year: a right-aligned input with Save, a sub-line
  "Your figure for 2026 · saved 10 Dec" or "not entered yet") · **= Expected reported assets**
  (`bk-tot`) · Actual reported assets · **Difference (actual − expected)** (`bk-grand`, `--bad`
  when negative).
- **"What makes up the difference"**, a `<details>` under it: Expenses in the book (−) · Biaya
  Hidup added back (+) · Other equity changes · Reported liabilities change · Not-reported
  liabilities change · Not-reported assets change (−). Total row "= difference ✓" in `--good`, or
  "(does not match the difference)" in `--bad`.
- A muted note under it: "Reported means ticked in the Chart of accounts. Untick an account there
  to take it out."


- Every figure opens the General ledger for its accounts and dates.
- Clarified 2026-12-10 (as built, `js/cals.js`): the start figure is the balance at the end of that
  day and the period is the day after the start → the end; start figures open the ledger up to the start,
  end figures and period lines from the day after the start to the end. The two footer rows name their
  accounts in a small sub-line. An end before the start is read the right way round. Biaya Hidup takes
  "85.000.000", "Rp 85.000.000" or "-1.000"; Enter or Save stores it, an empty field + Save clears the
  year; a wrong entry shows an error under the field. The breakdown's open state is kept for the session.
  Phones: the calculation keeps two columns; the field and Save wrap under each other when narrow.

### 11.10h Reported CALS: Biaya Hidup as Reported and Real (2026-12-21)

Owner, 2026-12-21, with their own sheet: "Reported should be derived from actual SPT, Real come from
accounts I tick reported"; Other income typed per column; Titipan uang under Saldo harta. Replaces the
Calculation card of §11.10e (the typed Biaya Hidup, Expected, Difference and "What makes up the
difference" are gone; `calsBH` stays in the state).
- **Calculation · Biaya Hidup** card, `table.data cl-calc cl-two`, columns Description · **Reported**
  ("as in the SPT") · **Real** ("your ticked accounts"):
  Saldo awal (Reported: total of the filed SPT harta of the year before the end date's year, §11.12, with
  an "SPT pack" link; Real: all assets at the start, ticked or not, owner 2026-12-22) · + Pendapatan (Reported: typed; Real: ticked
  income accounts in the period) · + Other income (typed in both) · + Hibah (both columns: the
  change in the Hibah accounts, owner 2026-12-22) · Saldo harta sekarang (Reported: ticked assets at the end; Real: all assets at the end, ticked or not, owner
  2026-12-22; Piutang left out of both) ·
  + Titipan uang (typed once in the Reported column, owner 2026-12-22; the Real column shows the same
  figure; since 2026-12-23 it is **added** to Saldo harta: money counted before it reaches the bank
  account) ·
  **= Biaya Hidup** (`bk-grand`, what is left over) · Biaya Hidup / bulan (`bk-tot`, ÷ the months from
  the start to the end, a part month counts).
- **Order and folding** (owner 2026-12-23): the Calculation card comes first, the balance sheet card
  ("Balance sheet · start → end") below it. The balance sheet has a Collapse / Expand button in its card
  head (`aria-expanded`, remembered per device in `et_cals_bs`, open by default). Folded, only the head
  and the Start / End chips show, so the dates can still be changed.
- **Expected assets** view (owner 2026-12-22, "similar to EO Ledger", Reported column only): a `seg sm`
  switch in the card head (Biaya Hidup · Expected assets, remembered per device in `et_cals_calc`). One
  figure column: Saldo awal (filed SPT) · + Pendapatan (typed) · + Other income (typed, Reported) · + Hibah
  · Biaya Hidup / bulan (typed, `calsIn[year].bhMonth`) · − Biaya Hidup (× months) · **= Expected harta**
  (`bk-tot`) · Saldo harta sekarang (ticked) · + Titipan uang (typed) · **= Actual harta** (`bk-tot`) ·
  **Difference** = actual − expected (`bk-grand`, red when below zero). Typed fields are shared with the
  Biaya Hidup view.
- Typed fields are right-aligned inputs; they save on change (leaving the field) or Enter, per tax year
  (the end date's year); a wrong entry shows an error under the card. Reported Biaya Hidup shows — until
  the filed SPT, Pendapatan and Hibah are there, with a note naming what is missing.
- **Piutang never counts** (owner, 2026-12-21: "Always ignore my piutang and piutang perorangan"):
  receivable accounts (own or parent group name starting "Piutang", or saying "receivable") are left out
  of Saldo awal (Real) and Saldo harta sekarang; the sub-line says "without Piutang (Rp … left out)".
  They stay in the balance sheet table above.
- Real figures open the General ledger like every other figure. The Excel file has the same two columns.

### 11.10f One Financial statements page; Hibah in Reported CALS (2026-12-14)

Owner, 2026-12-14: "Combine the Income statement and BS. Reported CALS should include Hibah as
well." Answers: the two statements as tabs of one page; Hibah = the equity accounts named Hibah
(EO Ledger's rule). Where this section and §11.10e disagree, this section wins.

**Financial statements** (Books group, key `bs`, order 40, icon `scale`, short label "Statements"),
replacing the separate Balance sheet and Income statement pages.
- Page head "Financial statements"; its description and its Download Excel follow the open tab.
- Under the head a segmented control (`seg`, as on Spending): **Balance sheet · Income statement**.
  Each tab is the §11.10e statement card unchanged, with its own column-header dates, phone chips,
  Excel file name, ledger links and check row. Default tab: Balance sheet.
- The old Income statement key is an alias: every way in that named it (Ask Claude, links) opens
  this page on the Income statement tab. Opening the page from the menu shows the Balance sheet
  tab.

**Reported CALS, + Hibah.** The calculation becomes Saldo awal · + Pendapatan · **+ Hibah** · −
Biaya Hidup · = Expected reported assets · Actual · Difference.
- + Hibah = the change from start to end in every equity account whose own name, or a parent
  group's name, starts with "Hibah"; sub-line "Change in the Hibah accounts, <period>", or "No
  Hibah account has a balance on these dates". The figure opens those accounts in the General
  ledger for the period.
- In "What makes up the difference", "Other equity changes" leaves the Hibah accounts out (sub-line
  "Capital put in or taken out, Hibah left out"), so the total still equals the difference.
- Excel carries the "+ Hibah" step.

### 11.10g Entries; four statement tabs; Cash flow (2026-12-14)

Owner, 2026-12-14: Financial statements and Reported CALS as tabs of one page; Journals and General
ledger together; a net cash flow of current assets only, leaving out some one-off costs and Hibah.
Answers: tabs Balance sheet · Income statement · Reported CALS · Cash flow (Trial balance stays its
own page); one Entries page; the owner ticks the accounts to leave out once (saved privately);
current assets = the whole Current assets group. This section wins over §11.10e/f where they
disagree.

**Books menu:** Chart of accounts · Entries · Financial statements · Trial balance · Periods · Audit
trail.

**Tabbed pages (one rule for both).** A page with tabs shows its view's own page head (title,
description, actions follow the open tab), then a segmented control (`seg`) of its tabs, then the
view. Every old page key is a tab key: opening it (menu link, ledger link, Ask Claude) opens the page
on that tab; the menu item highlighted is the page. Choosing the page from the menu opens its first
tab (Journals, Balance sheet).
- **Entries** (key `journals`, order 20, icon `book-open`): tabs **Journals · General ledger**. Each
  tab keeps its own head (the ledger head names the account when one is chosen). A figure that opens
  the ledger, or a journal, lands on the right tab.
- **Financial statements** (key `bs`): tabs **Balance sheet · Income statement · Reported CALS ·
  Cash flow**. Reported CALS (§11.10e/f) and Cash flow each keep their own description and Download
  Excel. A tab whose module did not load is not shown.

**Cash flow tab** (key `cf`). Question: *"How much money came into and went out of my current
assets?"* (Owner, 2026-12-15: current assets only for now; the left-out accounts and the Hibah rule
are off this tab. Separate cash flows, named groups of accounts kept apart from the everyday figure,
are the next step.)
- Current assets (fixed 2026-12-15): the app finds them, the owner can change them.
  1. The postable accounts under the top-most asset header named "Current assets" (also "Aset
     lancar", "Aktiva lancar", "Harta lancar"; a header such as "Aktiva lancar lainnya" only when no
     other matches), plus any asset account outside every asset header whose account type is a
     current one (cash and bank, receivables, inventory, other current assets).
  2. No such header (an Accurate chart not yet moved to the ERP chart): every asset account of a
     current type.
  3. Neither: the accounts under the header coded 1100.
  The owner's changes on top: counted = (found + added) − taken out. None at all → empty state
  "No current-asset accounts found" with a Choose accounts button.
- Dates: Start and End chips in the summary card head (pickers `cf-start` / `cf-end`), default 31
  Dec of last year → today, kept for the session. Period = start + 1 day → end; posted journals only.
- **Summary card:** Current assets at the start · **+ Money in** (journals that raised current
  assets) · **− Money out** (journals that lowered them) · Current assets at the end (`bk-tot`) ·
  **= Net cash flow** (`bk-grand`, `--good` / `--bad`), then the check row "money in + money out =
  change in balances" (0 ✓). Each figure opens the current assets in Entries › General ledger for its
  dates. Note line: a move between two current-asset accounts is neither in nor out; a card purchase
  counts when the card is paid.
- **By month** table (flush card): Month · Money in · Money out · Net, with a Total row. On phones
  only Net stays as a column; in and out are a sub-line under the month.
- **Counted as current assets** card (after By month): every counted account as a badge; the
  subtitle says how many, how they were found and what the owner changed; button Change opens a
  tick-box sheet of every postable asset account (the app's ones marked "found by the app"), with
  a search box and "Use the app's choice". When the counted accounts hold no money and have no
  journal in the period, the summary card says so in one line instead of showing bare zeros.
- Per posted journal: m = its net movement in current assets; m > 0 is money in, m < 0 money out.
- The left-out ticks saved on 2026-12-14 (`STATE.cfLeaveOut`) stay in the owner's state, unused, for
  the separate cash flows.
- Excel `cash-flow-<start>_<end>.xlsx`: summary, months, the counted current assets.

### 11.10c Move to the ERP chart (2026-11-11)

A wide sheet from Settings › Your book.
- **Intro:** "Your accounts get the ERP's numbering (1000 Assets … 9000 Income tax). Balances
  don't change. Old codes are kept, so Month-end and Accurate still match."
- **Table:** Old code · Name · Type · **New code** (an editable field with the standard header it
  sits under as its `help` line) · a confidence badge (Sure `good`, Check `warn`).
- **Filter chips:** All · To check.
- **Footer:** Cancel and primary **Move my chart**. The button is disabled while any new code is
  empty, duplicated, or under a header of another type.
- **On confirm:** the gate runs. Any difference stops the move and lists the accounts. Success is
  a good toast, "n accounts moved · balances unchanged".

### 11.11 Home (v2, 2026-11-03)

Question: *"How is my wealth doing, and what needs me?"* The landing page.

```
Home                                       [Book | Market]  [hide]
┌ Net worth ─────────────┐┌ Real savings (12 months) ─────────────┐
│ Rp 1,2 M  ▲ month · YTD ││ ▮ ▮ ▯ ▮ ▮ …  3 / 6 / 12-mo averages  │
└─────────────────────────┘└────────────────────────────────────────┘
┌ Wealth bridge · [Month ▾] ──────────────────┐┌ Detail ──────────┐
│ Opening ▮ Income ▮ Expenses ▮ Reval. ▮ Other ▮ Closing ││ vouchers behind │
└──────────────────────────────────────────────┘└──────────────────┘
┌ Liquidity ┐┌ Debts ┐┌ Coming up (14 days) ┐┌ Data freshness ┐
```

- **Layout:** the 12-column grid — net worth (5) beside real savings (7), the bridge (7) beside
  its detail panel, then liquidity, debts, coming up and freshness. Phones: one column in the same
  order.
- **Bridge waterfall:** opening and closing bars solid `--accent`; parts float between them,
  increases `--good`, decreases `--bad`; each part is a button that opens its detail (the
  vouchers, via Journals). The parts always sum to the change: **Other** is the exact remainder
  and says so in the footnote (§9.3a). Revaluation appears only for months with recorded market
  values (Market view).
- **Provisional:** months after the book's last month-end are filled from statements and typed
  income. Their bars are drawn at 25% fill with a 1.5px outline in the same colour, labelled
  `Provisional` (warn) on the card and in the legend; typed income drops out once ticked Posted.
- **Savings chart:** monthly real savings (= net-worth change) as bars, `--good` up / `--bad` down,
  provisional months outlined; 3/6/12-month averages, best and worst month as facts under it.
  Months that are mostly equity moves get the flag badge (§8.4): outlined in `--warn`, badged in
  the table, and a `*` footnote on every fact and on "real savings this year" that includes one.
- **Liquidity:** cash + deposits and months of runway at the average spend. **Debts:** cards and
  loans with the next due date and amount (from the statement calendar).
- **Coming up:** statements and dues in the next 14 days plus anything late or overdue, sorted by
  date; empty state "Nothing due in the next 14 days".
- **Freshness badges:** book as-of, last statement per account, last Gmail sync. A book older than
  40 days, a statement older than 35 days or a Gmail sync older than 7 days is `Stale` (warn); no
  data is `Missing`. Every statement row also has a second sub-line `Next ~5–8 Nov` (the expected
  arrival, a window when it varies; manual: `Next early Dec · you download this from the bank’s
  app`; when used: `Next ~2 Dec, only if the card was used`) and a badge for late (bad), manual
  download (warn) or only-when-used (neutral); an only-when-used account is never `Stale`.
  The same wording is used in the Accounts column and the Statement calendar card, which adds a
  reason line (learned from n statements / default lag).
- Hide amounts (§20) blurs every figure on Home, details included.

### 11.12 Plan and wealth extras (v2, 2026-11-03)

- **Budgets:** one row per category: spent / budget with the pace tick (§8.10), projected
  month-end, badge `On track` / `On pace to overspend` / `Over budget`. Month picker in the header.
- **Goals:** a progress bar per goal (§8.10) with target, by-date and the pace needed; a goal counts
  from the month it was created (`since`).
- **Investment returns:** cost (book) vs market, unrealised gain and return per holding and overall;
  holdings without a market value show `Book only`; the method footnote (§9.3a).
- **SPT pack:** year picker in the header; year-end assets and liabilities (the "Reported" ticks),
  receivables with age, currency exposure; statement-table rules (§8.8); Excel export.
- **SPT pack › Last filed SPT** (2026-12-21, `js/sptfiled.js`): the asset list the owner actually filed for
  the picked tax year. Four KPIs (filed total · book harta at that year end with filed − book · book
  harta now with the change since filing · "To look at" = book accounts not in the SPT + filed rows not
  linked), then one comparison table per account (Filed in SPT · Book Dec · Filed − book · Book now ·
  Since filing; a zero difference shows a green "Matches" badge) with two group rows, "Filed rows with
  no account in your book" and "In your book, not in the filed SPT", and a Total harta row. Below it the
  Filed rows card: one row per filed line with a picker to link it to a book account, Edit and Remove;
  a row with the same amount as an earlier one gets a warn badge "Same amount as row N" (often the
  same money listed twice). Import Excel (confirm sheet with rows, total and links; replaces that year's
  list) and Template / Download list in the card head; the SPT Excel gains About, Filed SPT and Filed vs
  book sheets when a list exists. Empty state: "No filed SPT for tax year N yet" with the steps.

### 11.12a SPT vs Real (2026-12-23)

**One SPT page with two tabs** (owner, 2026-12-23: "Combine them into tabs like the financial
statements"): Wealth › **SPT** (key `sptreal`, icon `file-text`, last in the group), a `seg` under the
page head, **SPT vs Real** first, then **SPT pack** (tab key `spt`, §11.12). The menu opens the first tab.
Each tab keeps its own actions in the head. SPT vs Real (`js/sptreal.js`) answers:
*"What did I file, what will I report next, and what do I actually own?"*
- **Three names, one meaning each.** *Filed SPT* = the filed list, latest year. *Next SPT* = the ticked
  accounts at today's balance, for the year after the filed one. *Real* = every asset in the book, ticked
  or not, at book value. Piutang is in neither Next SPT nor Real.
- **KPIs:** Filed SPT · Next SPT · Real · Real, not in Next SPT.
- **From your SPT to what you own** (`span-7`): filed total, then only the steps that are not zero (filed
  Piutang, filed rows with no account, filed amount differs from the book, balances moved, not in the
  filed SPT, new since filing), then Real and a check row ("Adds up", or "Off by …" in `--bad`).
- **From real assets to net worth** (`span-5`): Real + Piutang − Debts = Net worth (the Net worth page's
  book figure). Titipan uang is listed last and not counted.
- **Account by account:** Account · Filed SPT · Next SPT (tick and amount, or "Not reported") · Real ·
  Real − filed · What the app sees (one badge). `All · Gaps only` switch; totals always cover all accounts.
  Filed rows with no account close the table. Phones use the stacked `ex-rows` layout.
- **Ticks per year:** a change counts for the next return onwards. Years already filed keep the ticks
  they had, and their boxes on the SPT pack are disabled.
- Without a filed list: "Add your last filed SPT first", with a button to the SPT pack.

### 11.13 Ask Claude — the assistant (v5, 2026-11-12)

Question: *"Can you do this for me?"* One assistant for the whole app. It can take you to a page,
make small edits and draft new entries. It **never applies anything on its own**: every change goes
into one change set that you review and approve together. Contract: `docs/v5-assistant.md`.

```
Web: the drawer opens on the right; the page stays visible and usable on the left
┌ page …………………………………………┐┌ Ask Claude ─────────────── ✕ ┐
│                          ││ you: put Oct rides under …   │
│                          ││ ◦ Looked up October spending │
│                          ││ Claude: 6 rides found …      │
│                          ││┌ Change set · 7 changes ────┐│
│                          │││ ☑ Category · 6 transactions ││
│                          │││   RIDE 3 Oct  Food → Transp.││
│                          │││ ☑ Budget · Transport        ││
│                          │││   none → Rp 1,5 jt          ││
│                          │││ Everything affected ▾       ││
│                          │││   Oct Transport 0,4 → 0,9 jt││
│                          │││   Oct Food      2,1 → 1,6 jt││
│                          │││   Transport budget  — → 60% ││
│                          │││ [Leave all out] [Apply all 7]││
│                          ││└─────────────────────────────┘│
│                     (✦)  ││ [ Ask Claude…            ↑ ] │
└──────────────────────────┘└──────────────────────────────┘
```

- **Entry points:**
  - **Web and tablet:** a 48px round button with the `sparkles` icon, fixed at the bottom right.
    It uses `--accent` on `--surface-3` with a 1px `--border`, the same quiet style as the icon
    buttons, and no glow. It sits 24px from the edges, and its tooltip reads "Ask Claude (Ctrl+K)".
  - **Phones:** a `sparkles` icon button in the top app bar, before the `+` (§3.3). The bottom
    bar stays at exactly five tabs.
  - **Everywhere:** Ctrl+K (⌘K on a Mac) opens the assistant and Esc closes it. The button is
    hidden while the panel is open.
- **Panel:**
  - **Web (≥ 1024px):** a right drawer, 420px wide, full height, on `--surface-2` with a
    `--border` left edge, and no scrim, so the page beside it stays usable and navigation shows
    straight away. The page content shifts left by the drawer's width (no overlap) when the window
    is ≥ 1280px; below that the drawer floats over the page with a soft shadow.
  - **Phones and tablet portrait:** a full-height sheet (§8.11, snap 92%).
  - The header has the title "Ask Claude", the model name in small `--text-3`, a **New chat**
    button and ✕.
  - The input is pinned at the bottom: a textarea that grows to 5 lines, where Enter sends and
    Shift+Enter adds a new line.
- **Conversation:**
  - Your messages are on `--surface-3` bubbles, right-aligned. Claude's replies are plain text on
    the panel, left-aligned, with no bubble; short markdown (bold, lists) is rendered and no raw
    HTML is shown.
  - While Claude works, each look-up shows as one quiet `--text-3` line with a small icon, for
    example "◦ Looked up October spending" or "◦ Read card position · Maybank". They stay in the
    transcript, collapsed into "n look-ups" when there are more than 3.
  - A spinner line reads "Claude is thinking…", next to a **Stop** button that cancels the
    request.
  - The chat lives for this tab only and is not saved. **New chat** clears it. Applied change sets
    are kept in the log (below).
- **Empty state:** "Ask me to find, fix or add something." Three example chips depend on the page,
  for example on Spending "Recategorise this month's ride-app trips", on Budgets "Suggest
  budgets from my last 3 months", on Journals "Record a transfer between my accounts". A tap fills
  the input; it does not send.
- **No key yet:** the panel says "Add your Anthropic API key in Settings › AI to use Claude" and
  shows an **Open Settings** button; the input is disabled.
- **Navigation:** when Claude opens a page, it happens at once and needs no approval, because it
  changes no data. A line "→ Opened Spending · October · Transport" appears in the chat. On phones
  the sheet closes so the page can be seen; reopening it brings the chat back.
- **Change set card** (one per Claude answer that proposes changes; a later answer replaces it
  while it is unapplied):
  - **Title:** "Change set · n changes", then a one-line summary from Claude.
  - **Groups**, each with its own tick box, in this order: Categories, Notes, Budgets, Goals,
    Journals, Income, Manual transactions, Card paid-through, Month-end balances, Cash movement
    types, Checklist and SPT ticks, Checks, Posted journals, Names, Accurate (the last three
    2026-12-10).
  - **Checks items** (2026-12-10) show the statement line or alert (date · description · amount,
    then the account) and its state before → after ("Not in yet" → "Ignored" / "Between my
    accounts" / "Added to spending" / "Matched to …"; an alert "Not on statement" → "Kept in your
    totals" / "Excluded from your totals").
  - **Posted journals items** (2026-12-10) show the journal number in bold, then each change before
    → after (Date, Description, Reference), and for new lines each line as "account amount Dr/Cr ·
    memo". A combine shows "Into **JV/…** · date · description · total" and, below in `--text-3`,
    "Voided and pointing to it: JV/…, JV/…".
  - **Names items** (2026-12-10) show date · amount, then the old name struck through → the new one.
  - **Accurate item** (2026-12-10): "One adjusting journal dated … · n accounts · total", and below
    "Downloaded on Apply; importing it into Accurate is a separate step."
  - **Each item** shows what changes, before → after: the old value struck through in `--text-3`,
    then the new value in `--text-1`.
  - **Transactions** use the compact transaction row (§8.9): date · merchant · amount ·
    from → to. More than 5 rows fold into "Show all n".
  - **Journals** show the debit/credit lines as a small table, with the number "JV/… (given when
    posted)".
  - **Everything affected** opens by default when there are ≤ 6 lines. Each line is before →
    after:
    - category totals per affected month;
    - budget used this month (%, with the §8.10 status badge);
    - each account balance a journal or income touches;
    - the card's current outstanding;
    - the month-end difference per account;
    - cash in/out per affected month;
    - on Checks, per account and statement: the open count and each side's difference;
    - for posted journals (2026-12-10): each account whose lines move, the months the set reopens as
      one line ("November 2025 – September 2026 · 11 periods: Closed → Reopened, then closed
      again"), "Year-end journal YYYY: Posted → Voided and posted again" when December is among
      them, and for a combine the first journal's line count;
    - the Accurate import file: "as of … → n lines, downloaded on Apply".
    A change that moves a total by more than 20%, or puts a budget over, is marked with a
    `--warn` dot.
  - **Blocked item:** `--bad-soft` background, the reason in plain words ("October is closed —
    reopen it in Books › Periods first"), its tick box disabled, and a link to the page.
    **Apply all** stays disabled until it is ticked off or Claude fixes it.
  - **Footer:** **Apply all (n)** (primary, counting the ticked items) and **Leave all out**
    (secondary). There is no per-item Apply: approval is one action, as the owner asked.
- **After Apply:**
  - The card turns into a summary, "Applied · 7 changes · 14:32", with an **Undo all** button.
  - A toast reads "Applied 7 changes" with **Undo**.
  - Undo of a posted journal voids it with the reason "Undo of Ask Claude change set"; the voucher
    stays in its history.
  - When an item can't be undone because it changed since, the summary says which ones were skipped.
- **Never on offer:** Claude has no way to delete, hide, void, change rules, change the chart of
  accounts, renumber, close periods, import, restore or change Settings. When asked, it says so and
  offers to open the page where you can do it yourself.
- **Errors:** they reuse the AI messages of §11.10b (no key, 401/403/429, offline, timeout, cut
  off) as a `--bad-soft` note in the chat with **Try again**. A failed request never leaves a
  half-built change set.
- **Hide amounts (§20):** every figure in the panel blurs too.

### 11.14 Checks — statement matching in one place (round 2, 2026-11-17; statement layout 2026-11-17; Match… round 3)

Question: *"Is there anything on my statements I haven't accounted for?"* The owner's words for the
layout: like a statement, with both sides in columns and the transactions in rows, so what is not
in yet is plain to see.

```
Checks
9 lines to sort · 2 alerts to check                ← the answer; "Everything matches" at 0 / 0

[▣ Savings ••1111  4] [▣ Savings ••2222  7] [▭ Card ••0022  2] [▭ Card ••0033]   ← accounts
[ 30 Sept · 2 not in yet ▾ ]  2 not in yet  Details                              ← period

┌ Savings ••2222 · 30 Sept ─────────────────────── [All | Not in yet · 6] [Select] ┐
│ DATE    DESCRIPTION           ON STATEMENT   IN THE APP                          │
│ 5 Sept  PAYER A                −Rp 85.000    Not in yet     [Add to spending] [Between my accounts] [Ignore] [⋯] │
│ 7 Sept  SHOP B                 −Rp 40.000    −Rp 40.000     Journal JV/2026/00012 │
│ 9 Sept  CLIENT C              +Rp 500.000    +Rp 500.000    Income               │
│ 12 Sept ALERT D           Not on statement   −Rp 30.000     Spending  [Exclude] [Keep] │
│ ─────────────────────────────────────────────────────────────────────────────── │
│         Money out              Rp 125.000    Rp 70.000      Difference Rp 55.000 │
│         Money in               Rp 500.000    Rp 500.000     No difference        │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- **Where it is.** Its own page (`js/checks.js`), in the top group after Credit cards: Home ·
  Spending · Credit cards · Checks. Always in the menu. On phones it is the first row of More; the
  bottom bar stays Home · Spending · Cards · Net worth · More. The menu item and the More row carry
  the open-items count (§3.2) = statement lines nothing accounts for + alerts not decided.
- **The answer line** opens the page (§1): "9 lines to sort · 2 alerts to check", only the parts
  above 0; "Everything matches" with a `--good` check icon when both are 0. It counts exactly what
  the sheets mark as open, over every account and period.
- **Start date** (owner 2026-11-18: "ignore everything until October, assume clean"): under the
  answer, one line "Checking from **1 Oct 2026** · everything before counts as checked" with
  **Change**, or "Checking your whole history" with **Start later**. The button opens a sheet with
  one date field (Save, and **Check everything** to clear it). Lines, alerts, income and periods
  ending before the date leave the sheets, the counts and the "Check" chip on spending rows.
  Matching and spending are not touched: statement additions and corrected amounts before the
  date stay as they are. Stored in the Drive file as `stmtFix.cfg.from` (dated, merged); Undo.
- **Accounts to check** (owner 2026-12-10: "Checks only for" two bank accounts): a second line,
  "Accounts: **<labels>** · Change", or "Checking every account" with **Choose accounts** (hidden
  while there is only one account). The button opens a sheet with one tick box per rupiah
  statement account (bank or card icon, the label from the statement file), Save, and **Check all
  accounts** when a choice is stored; Save with nothing ticked shows "Tick at least one account."
  Unticked accounts leave the picker, the sheets, the counts, the menu badge, Match… and the
  "Check" chip, and Ask Claude's Checks tools refuse them. Matching and spending are not touched.
  Stored as `stmtFix.cfg.accounts` (dated, merged; the account numbers never enter the code); Undo.
- **No statement file yet:** one card with the empty state "Checks needs your bank and card
  statements" and a button to Cash movements, where the file is connected.
- **Picker.** One filter chip (§8.4) per rupiah account with statements or lines in the sync
  period, bank accounts first, then cards; each with its open count (the §3.2 pill) when above 0.
  Then a select of that account's periods, newest first, each option saying its state
  (`Reconciled`, `n differences`, `n not in yet`, `All in`), the same state as a badge beside it,
  and **Details** (ghost) for a statement checked against alerts, which opens the existing
  statement sheet. Lines outside every statement period (after the last statement, or an account
  with no statements) are grouped by calendar month, labelled "Oct 2026 · no statement". On
  opening, the newest period with something open is shown, else the newest closed statement. The
  choice is a per-viewer convenience kept in memory only, never in the Drive file.
- **The sheet** (one card): title "account · period", sub-line the dates and the number of
  transactions; in the head a segmented control **All | Not in yet · n** (default All) and
  **Select**. Columns: Date · Description · On statement · In the app (amount plus a short plain
  label of what holds it) · Action. Rows by date. "Not in yet" and "Not on statement" are `--warn`
  text; a row that needs the owner, or whose two amounts differ, has a `--warn-soft` background.
  No chips in rows (§8.4).

  | Row | On statement | In the app | Actions |
  |---|---|---|---|
  | Alert matched to the line | amount | amount · "Spending" | none; when the amounts differ: "Spending · amount corrected", highlighted, **Undo** (or **Use statement** once undone) |
  | Matched by you (Match…, round 3) | amount | amount · "Spending · matched by you" / "Income · matched by you" | **Unmatch**; when the amounts differ the row is highlighted, reads "Spending · amount corrected · matched by you" and also has **Undo** / **Use statement** |
  | Charge added from the statement | amount | amount · "Added from statement" ("Spending · added by you" when the owner added it) | **Remove**, **Match…**; a removed one reads "Removed" with **Add back** |
  | In a journal / linked to income | amount | amount · "Journal JV/…" or "Journal draft" / "Income" | none |
  | Moves between own accounts, card payments, investments | amount | "Between my accounts" / "Card payment" / "Investment" | none |
  | Not in yet (a bank line nothing accounts for) | amount | "Not in yet" (warn), highlighted | **Add to spending** (only for a line the matching would count as a charge) or **Add to income** (money in), **Match…**, **Between my accounts**, **Ignore**, **⋯** |
  | A refund paid into a bank account | +amount | "Not in yet · refund" | **Between my accounts**, **Ignore** (never Add to income: a refund is not income) |
  | Sorted by you | amount | "Ignored" / "Between my accounts" | **Undo** ("Undo for this payer" under a payer rule) |
  | Alert not found on a closed statement | "Not on statement" (warn) | amount · "Spending", highlighted | **Exclude**, **Match…**, **Keep**; decided: "Excluded" with **Undo**, or "Spending · kept" with **Undo** and **Match…** |
  | Income typed in for this account, linked to no line | "Not on statement" | amount · "Income" | **Match…**, **Open in Income** |
  | A spending entry you typed in (Add transaction), whose bank is linked to this account | "Not on statement" | amount · "Spending · entered by you" | **Match…** (not highlighted and not counted as open: a cash purchase is never on a statement) |
  | Card line, no alerts linked to that card / statement still open | amount | "Not checked · no alerts linked to this card" / "Statement still open" | none |

  - **Add to spending:** the line becomes an ordinary Spending row, exactly like a charge the
    matching added by itself (notes, category, split, To journal all work), counted once.
    Toast "Added to your spending · Undo".
  - **Add to income:** opens the Income form (§11.9) filled in from the line (date, amount,
    payer, "Received into" when the account is mapped); saving links the entry to that exact line.
    Without the wealth snapshot or the book it is disabled, with the hint "Income needs your book:
    set it up in Settings › Your book".
  - **Between my accounts** re-tags the line with the Cash movements tag; **Ignore** records that
    the line needs nothing. Both toast with Undo.
  - **⋯** (icon button) opens "Between my accounts: all n from this payer" and "Ignore: all n
    from this payer" when the payer has more than one line (n = its lines in the statement file,
    as on Cash movements). On phones Ignore moves into this menu, so a row has at most two lines of
    buttons.
  - **Select** puts a tick box on the visible "not in yet" bank lines and shows the bulk bar
    "n selected · Select all shown · Between my accounts · Ignore selected · Cancel"; one toast,
    one Undo for the batch.
  - **Match…** (ghost button, round 3) pairs a statement line by hand with an entry the app
    already has, when the automatic matching could not (amount or date differ, a typed-in entry,
    income the automatic rule missed). It opens a sheet (§8.11):

    ```
    Match this line                                       ✕
    5 Sept · QR WARUNG TEST · Second savings ••2222   −Rp 85.000   ← the item
    [ Search ]
    3 Sept  Corner shop · entered by you · Rp 5.000 less · 2 days earlier   −Rp 80.000
    12 Sept Ride app · Maybank · Rp 6.000 more · 7 days later              −Rp 91.000
    Show all from this account and month
    ```

    - Title "Match this line" (from a statement line) or "Match this entry" (from an alert, an
      income entry or a typed-in spending entry). On top, the item: date, description, account,
      amount. Below, the candidates from the other side, each a tappable list row (§8.9) with date,
      description, a quiet sub-line (bank or account, and the difference only when not zero:
      "Rp 6.000 more · 2 days later") and the amount.
    - Candidates: within 10 days of the item's date, closest amount first, then closest date.
      **Show all from this account and month** (a ghost link, only when it adds rows) widens to
      the whole statement period. The search box filters by text and amount.
    - What is offered. A money-out line: the e-mail alerts of a bank linked to that account that
      are not paired yet (matched, or excluded), and spending entries typed in with Add
      transaction (any bank) not paired yet. A money-in line: income entries received into that
      account's book account and linked to no line. An alert: the money-out lines of its linked
      account that nothing else accounts for (not matched, not in a journal, not ignored; a line
      added from the statement or by you is offered, the match then replaces it). A typed-in
      entry: the same, on every bank account. An income entry: the money-in lines of the accounts
      mapped to its book account.
    - Empty: "Nothing in the app to match. Use Add to spending / Add to income instead." (from a
      line) or "No open statement line to match this to." (from an entry).
    - Tapping a candidate matches the two, closes the sheet and toasts "Matched · Undo"; Undo puts
      back exactly what was there before (an earlier link included). The row then shows both
      amounts, the app side taking the statement's amount exactly as for an automatic match
      (Undo / Use statement and the foot behave the same), and the label ends "· matched by you".
      **Unmatch** on that row returns both sides to open (toast with Undo).
    - Never twice: a line or an entry is matched once at most; a match replaces an earlier Add to
      spending on that line (the old decision is kept, not deleted); a matched alert is no longer
      "Not on statement"; Spending counts the transaction once; a matched line can still not
      become a second journal from Cash movements.
    - On phones Match… sits with the row's main action and Ignore stays in ⋯, so a row keeps at
      most two lines of buttons.
  - **Not in yet** filter: only the rows that need the owner, plus income with no statement line.
- **Foot of the sheet:** "Charges" (cards) or "Money out", and for bank accounts "Money in" (only
  when there is any). Each row gives the statement's total, the app's total and the difference.
  The statement side is always what the statement says: money out counts the charges the matching
  counts (for a statement checked against alerts exactly its `charges`, and the app side its
  `after`), ignored lines included; money in counts the income-type lines and refunds. Under each
  row, only when not zero, a quiet row "Ignored by you" gives the sum of the lines ignored on that
  side. Difference = statement − in the app − ignored, so a fully sorted sheet ends at "No
  difference"; a non-zero difference is in `--warn`. Ignore decisions and payer rules only ever
  apply to bank-account lines, never to a card's.
- **Which lines can be open:** only lines on an account that is in the statement file, is not a
  card and is in rupiah; the same rule decides what the answer line counts and what the sheets
  show, so the two always agree.
- **The `Check` chip** on a Spending row opens this page at that alert: its account and period
  chosen, filter All, the row scrolled into view and marked with a 3px `--warn` bar on its left.
- **Ambiguous links:** when an e-mail bank fits several cards, a warn line above the picker says to
  choose one under Credit cards › History › Statement links.
- **Phones and narrow windows (below 1200px):** the table becomes stacked rows: line 1 date and
  description; line 2 two compact columns "Statement | In the app" side by side, each with a small
  label; then the actions. The foot keeps the same two columns. No horizontal page scroll.
- Nothing here ever deletes. Every decision is a dated entry in the private Drive file; undo writes
  a dated removal, so two devices converge on the newest decision.
- **Never twice.** A line added to spending cannot become a second journal from Cash movements
  (both rows carry the same statement line, and the book refuses the second); a line added as
  income is not offered for spending.
- **Ask Claude** sorts and matches lines on the accounts Checks covers (§11.13, 2026-12-10).
- **States:** loading shows the page skeleton; a render problem shows the standard error card
  (§12). If `js/checks.js` fails to load, the app works as before: the review and statement lists
  are back under Credit cards › History and the `Check` chip opens them there.

### 11.9 Settings

Sections as a left sub-nav (web) / grouped list (mobile):

1. **Appearance** — Theme: Dark · Light (segmented control). (Later: Hide amounts.)
2. **Categories** — list with colour + icon, rename, merge, add.
3. **Rules** — merchant → category, auto-note rules, date-category rules; each a searchable list
   with add/edit in a sheet/modal.
4. **Currencies** — FX rate defaults.
5. **Data** — Sync now, last sync, Export to Excel, Sign out.
6. **Your book** (v3, 2026-11-04; its own section card `#set-book` after Data, sub-nav "Your book") —
   the app's own ledger (docs/v3-ledger.md):
   - Before it is set up: one setting row saying what is missing ("Import the wealth snapshot
     first"), or a secondary **Set up my book** button; when the imported files don't tie, the row
     reads "Not set up: the files don't tie" with **Check again**, and a list of the differences
     (month · account, "your book Rp x · the file Rp y"; first 50, then "…and n more"). The pages keep
     showing the imported files meanwhile; nothing is alarming, so no banner.
   - Once set up: "Set up <date>" with the counts (vouchers, accounts, statement lines) and a `good`
     badge **In use**; **Last import** (kind, time, n new / differ / missing); then the review list:
     **New from Accurate (n)** with a secondary **Add all** and a ghost **Add** per row (title =
     description, sub-line = date · number · amount), and **Differs from Accurate (n)** rows with a
     `warn` badge **Differs** or **Missing in Accurate** and two ghost buttons **Take Accurate's
     version** (tooltip says the earlier version stays in its history / it is voided) and
     **Dismiss**. Empty: "Nothing to review."
   - After an import that brings new, differing or missing vouchers, an `info` banner
     "n new from Accurate · n differs · n missing" with **Review** (opens this section). Quiet
     otherwise: the only toast about the book itself is the one-time "Your book is set up · n
     vouchers".
6a. **AI** (v3, 2026-11-04; section `#set-ai` after Your book, sub-nav "AI") — the owner's own
   Anthropic API key: a key row ("Not set" with a neutral `Off` badge, or the masked key
   `sk-…••••1234` in monospace with when it was saved, **Test** secondary and **Remove** ghost in
   `--bad` with an Undo toast); a password field "Paste your API key" with primary **Save key**; a
   Model select (Sonnet 5.5 default, Opus 5.5, Haiku 5.5, one-line description); the `help` note
   "Your key is stored in your private Google Drive app folder and this device; set a spend limit on
   it at console.anthropic.com; your sentence and your chart of accounts are sent to Anthropic when
   you ask the AI."; and a status line for Test results and errors. The full key is never shown.
7. **About** — version, privacy note ("Your data lives in your private Google Drive app folder").

The theme choice is stored in `localStorage` (a per-device convenience, not personal data);
everything else stays in the Drive appData file as today.

---

## 12. States: loading, empty, error, offline

| State | Pattern |
|---|---|
| **First load (no cache)** | Full-page loader: monogram + wordmark, a thin `--accent` progress line and live step text ("Reading Gmail… 240 / 592"). |
| **Load with cache** | Render cached data instantly; sync status shows "Syncing…"; changed numbers update in place with a 200ms fade (no count-up). |
| **Card loading** | Skeleton blocks matching the final layout, `--surface-2` with a subtle 1.2s shimmer; disabled under reduced motion. Never a spinner in the middle of an empty card. |
| **Empty (no data in period)** | Inside the card: 40px `--text-3` icon, one line ("No spending this week"), one action ("Show this month"). |
| **Empty (brand-new user)** | Calm card: `inbox` icon in an `--accent-soft` circle, one line of explanation, primary action "Run first sync". No illustration, no glow. |
| **Error (card-level)** | Card keeps its frame; message in `--text-2` + "Retry" ghost button. |
| **Error (app-level)** | Banner at top of content, `--bad` soft background, cause + one action. |
| **Offline** | `--warn` banner: "You're offline — showing data from 14 Oct, 09:12". Edits queue and sync when back; queued count shown in the sync pill. |
| **Re-auth needed** | `--warn` banner + "Sign in again" button; data stays visible. |

---

## 13. Brand (v1.1)

The brand is deliberately quiet:

1. **Monogram** — a rounded square (radius 22%) in `--accent` holding three white horizontal bars
   (100% / 70% / 100% width, left-aligned): an abstract "E" that also reads as ledger lines. It
   doubles as the favicon / home-screen icon.
2. **Wordmark** — "ExpenseTrack" in Inter 600, −0.01em, `--text-1`; 15px in the sidebar, 18px on
   sign-in and the loader.
3. **Sign-in** — the split layout in §11.1. The only "brand surface" is the dark `--brand-panel`
   with a faint ledger grid.
4. **Month closed** (Phase 3) — the stepper fills with `--good`, plus a calm confirmation toast.

Never: glow, pixel fonts or pixel art, gradients on cards or text, glitch or other decorative
animation, gradients behind numbers.

---

## 14. Content, numbers & formatting

### 14.1 Money

| Context | Format | Example |
|---|---|---|
| Full (rows, tables, KPI on web) | `Rp` + `id-ID` grouping | `Rp 1.234.567` |
| Compact (charts, mobile KPIs ≥ 10 jt) | 1 decimal, `id-ID` comma decimal, `rb` / `jt` / `M` | `Rp 12,3 jt` · `Rp 850 rb` · `Rp 1,2 M` |
| Spend (outflow) in lists | minus sign (U+2212) | `−Rp 85.000` |
| Refund / credit | plus sign, `--good` | `+Rp 85.000` |
| Mixed currencies on one view | ISO code | `USD 12.50` → `IDR 196.250` |
| Unknown / not applicable | em dash | `—` |

- KPI totals of spend are shown **without** a minus sign (the label says "spend").
- Today's `fmtIDRShort` writes `1.2jt` (dot decimal) — switch to `1,2 jt` to match `id-ID`.
- Never round in a way that changes meaning: totals compute from raw values, then format.

### 14.2 Dates & time

- Lists: `14 Oct` (current year), `14 Oct 2025` (other years); day group headers "Today",
  "Yesterday", then `Mon 13 Oct`.
- Relative times only for freshness ("2 min ago", "3 d ago"); absolute dates for transactions.
- Periods spelled out in titles: "This month", "Sep 2026", "1 Jan – 14 Oct 2026".

### 14.3 Percentages & deltas

`▲ 8%` / `▼ 3%` with "vs last month" (or matching comparison) in `--text-3`. Whole numbers above 10%,
one decimal below (`▲ 2.4%`). Comparison basis must always be stated once per card.

### 14.4 Voice & microcopy

- Plain, short, English UI. Sentence case. No exclamation marks, no jargon ("Sync" not "Fetch
  watermark").
- Buttons are verbs: "Add transaction", "Run sync", "Flag to cancel".
- Errors say what happened + what to do: "Couldn't reach Gmail. Check your connection and retry."
- Confirmations are toasts in past tense: "Category updated · Undo".

---

## 15. Motion

| Token | Duration | Easing | Use |
|---|---|---|---|
| `--dur-fast` | 120ms | `ease-out` | Hover, press, toggles |
| `--dur-base` | 200ms | `cubic-bezier(.2,.8,.2,1)` | Tab/sub-tab change, row expand, number fade |
| `--dur-slow` | 280ms | `cubic-bezier(.2,.8,.2,1)` | Sheet/modal enter |
| `--dur-exit` | 180ms | `ease-in` | Sheet/modal exit (exits are faster than entries) |

- Animate `transform` and `opacity` only.
- Page/tab switches: content cross-fade 200ms, no sliding pages on web; on mobile a 12px upward
  fade-in.
- `prefers-reduced-motion: reduce` → durations to 0, shimmer off, charts render without
  animation.

---

## 16. Accessibility

Target **WCAG 2.2 AA** in both themes.

- **Contrast:** all text and semantic tokens were checked at ≥ 4.5:1 against every surface they sit
  on, in both themes (2026-10-15). `--text-3` is the floor — nothing dimmer for readable text.
  Category colours are for fills, icons and chart marks (non-text, ≥ 3:1), not for body text.
  Re-check if any token changes.
- **Colour never alone:** deltas use arrows + signs; status badges have text; chart series have
  legends and table view.
- **Targets:** ≥ 44×44px on touch; ≥ 32px on web with 8px spacing.
- **Focus:** visible 2px `--accent-text` ring with 2px offset on every interactive element; never
  `outline: none` without a replacement.
- **Keyboard:** full app usable without a mouse; sidebar arrow-key navigation; modals trap focus;
  Esc closes; focus returns to the trigger.
- **Semantics:** `<nav>` for sidebar/bottom bar, `<main>` for content, `<h1>` per page, card titles as
  `<h2>`; tables are real `<table>`s with `<th scope>`; icon buttons have `aria-label`.
- **Live regions:** sync status and toasts are `aria-live="polite"`; errors `assertive`.
- **Swipe alternatives:** every swipe action is reachable through the row's detail sheet.
- **Zoom:** layout holds at 200% browser zoom and with the OS large-text setting on mobile.

---

## 17. Implementation notes (mapping from today's code)

The app stays a **single `index.html` with no build step**. These notes map today's code to the
guideline so the redesign can be done incrementally.

### 17.1 Token mapping

| Today | Becomes |
|---|---|
| `--black #000` | `--bg` |
| `--glass-bg`, `--glass-border` (blurred glass) | `--surface-1` + `--border` (drop backdrop blur — solid surfaces read more crisply and scroll faster on phones) |
| `--beige`, `--white` | `--text-1` |
| `--muted` | `--text-2` |
| `--dim` | `--text-3` |
| `--beige06/12/30` tints | `--surface-2` / `--border` / `--border-strong` |
| `--yellow #FFCB05` | retired as UI accent → `--accent`. Kept nowhere else (a bank's brand colour should not be the app's accent once it is multi-bank) |
| `--taupe` | retired |
| `CATEGORIES[*].color` | §5.4 dark/light colours |
| `CATEGORIES[*].icon` (emoji) | §5.4 Lucide icon id |

### 17.2 Structure mapping

| Today | Becomes |
|---|---|
| `.tab-bar` / `.tab-btn` + `setTab()` | `<nav class="sidebar">` (web) + `<nav class="bottom-nav">` (mobile), both driving the same `setTab()` |
| Tabs `overview / cc / reporting / fx` | Sections `overview / spending / cards (sub: current, history, fx)` |
| `.hero` (3-col grid) + `.slabel` / `.sval` / `.sicon` | `.kpi-row` + `.kpi-card` (`.kpi-label`, `.kpi-value`, `.kpi-delta`) |
| `.table-title` with emoji | `.card-header` (icon + `h2` + description + control) |
| `.cat-card` grid | Ranked category bars component (§9.1) |
| `.tx-swipe-*` (mobile list) | Transaction row (§8.9) + swipe spec (§10.2) — extend, don't rewrite |
| `openEditModal / openAddModal / openSplitModal` | Same functions, rendered as modal (web) or bottom sheet (mobile) via one shared `openSheet()` shell |
| `setSyncBadge()` | Sync status component (§8.12), same states |
| `refresh-btn` row (Export, Sign out) | Moves to sidebar account menu / More / Settings › Data |
| `@media (max-width: 640px)` | Breakpoint set in §4 |
| `fmtIDR` / `fmtIDRShort` | `Rp` prefix + `id-ID` decimal comma (§14.1) |

### 17.3 Chart.js global theme (sketch)

```js
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function applyChartTheme() {
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
  Chart.defaults.font.size = 11;
  Chart.defaults.color = css('--text-3');
  Chart.defaults.borderColor = css('--border');
  Chart.defaults.plugins.legend.display = false;          // HTML legends instead
  Chart.defaults.plugins.tooltip.backgroundColor = css('--surface-3');
  Chart.defaults.plugins.tooltip.borderColor = css('--border-strong');
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.elements.line.tension = 0.4;
  Chart.defaults.elements.line.borderWidth = 2;
  Chart.defaults.elements.point.radius = 0;
  Chart.defaults.elements.point.hoverRadius = 6;
  Chart.defaults.elements.bar.borderRadius = 6;
  Chart.defaults.scale.grid.display = true;               // set x.grid.display=false per chart
}
// Re-run applyChartTheme() and re-render charts when the theme toggles.
```

### 17.4 New dependencies

Record in `browser-dependencies.json` when added:

- Google Fonts: Inter (400/500/600/700) — one `<link>` with `display=swap` (Silkscreen dropped in v1.1).
- Lucide icons — **not** a runtime dependency; the needed SVGs are copied into an inline sprite
  (ISC licence notice in a comment).

### 17.5 Theme switching

`<html data-theme="dark|light">`, set before first paint from `localStorage` (default `dark`) to
avoid a flash. `color-scheme` follows the theme so native inputs/scrollbars match.

---

## 18. Rollout increments

One reviewable increment at a time (per `WORKFLOW.md`); each ends with a local check on port 5500
at 375px and 1280px widths in both themes.

1. **Tokens, fonts, theme toggle** — new CSS variables, Inter, light theme, Settings › Appearance.
   No layout change.
2. **App shell** — sidebar, rail, bottom bar, top app bar, page headers; regroup tabs into
   Overview / Spending / Credit Cards (FX as sub-tab).
3. **Cards & KPIs** — card component, KPI row (spend-first), card headers with icons (emoji out).
4. **Charts** — global Chart.js theme, area trend, ranked category bars, HTML legends, mobile
   chart behaviour.
5. **Transactions** — row component, day grouping, swipe spec, sheets/modals shell, undo toasts.
6. **States & brand moments** — skeletons, empty/error/offline states, sign-in and first-sync
   screens, wordmark and favicon.
7. **Accessibility & polish pass** — keyboard, focus, contrast check, reduced motion, 200% zoom.

Phase 2/3 screens (§11.5–11.7) are designed against this system when those phases start.

---

## 19. Review checklist

Use before calling any UI change done.

**Visual**
- [ ] Only tokens used — no hard-coded hex values in new CSS
- [ ] Works in dark **and** light theme
- [ ] Numbers use tabular figures and the §14 formats
- [ ] Category colours/icons match §5.4
- [ ] Deltas coloured by meaning, with arrow + sign
- [ ] No emoji; icons from the sprite
- [ ] No glow, pixel font or decorative gradient anywhere (§13)

**Layout**
- [ ] Checked at 375, 768, 1024 and 1440px widths
- [ ] No horizontal page scroll on mobile
- [ ] Main answer of the screen visible without scrolling on a 375×812 phone

**Interaction**
- [ ] Every action reachable without swipe and without hover
- [ ] Destructive actions undoable
- [ ] Sync status visible and accurate
- [ ] Loading, empty and error states designed for every new card

**Accessibility**
- [ ] Contrast ≥ 4.5:1 for text, focus ring visible
- [ ] Touch targets ≥ 44px
- [ ] Keyboard path works; modals trap and return focus
- [ ] Reduced motion respected

**Privacy (pre-push gate)**
- [ ] No real merchant names, amounts, dates or personal rules in code, mockups or this file

---

## 20. Open items

Functional decisions, with the user's answers (2026-10-15):

1. **Hide-amounts mode** — **Yes.** A toggle (eye icon in the top bar) that blurs all money values
   for use in public.
2. **Bulk categorise** — **Yes.** Long-press multi-select on mobile, a checkbox column on web, to
   set the category for many rows at once.
3. **Budgets per category** — **Later.** The progress-bar component (§8.10) is ready for it.
4. **App rename** — **Decide later.** If ExpenseTrack becomes a wealth tracker, the wordmark (§13)
   changes; the system itself does not.
