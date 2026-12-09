# Code consolidation

Status: written 2026-12-07 on the one-time exception branch `refactor/consolidation`, which the owner authorised for this work only. Phases 1 to 4, 6, 7, 8, 9 and 10 are done, and decided items D-4, D-5, D-6, D-7, D-9 and D-10 are done (section 11). Phase 5 is done. The owner decisions still open are listed in the owner decisions table.

## Purpose

Feature work has settled, so this pass consolidates the code without adding features. It fixes the defects the audit found, removes dead code, merges duplicated logic into one owner, and keeps every `npm run verify` check at its current strength (`STD-5` to `STD-14`). Financial results must not change unless a phase names the change and its test.

## Baseline

- Measured 2026-12-07 at `0a65cc0`: about 44,000 production lines in `src`, 13,500 in `scripts`, and 21,000 lines of tests.
- `npm run verify` passed on that commit. The main bundle is 422 kB (131 kB gzip).
- The audit was four read-only passes: web interface, domain and data layers, scripts and audits, and dead code and size. Every defect listed below was confirmed by reading the code. Estimates of lines saved are approximate.

## Defects found

| ID  | Where                                                                | Defect                                                                                                                                                                                                                                                          | Phase   |
| --- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| C-1 | `app/session/stack/session-sync.ts` restore paths                    | When the account changes after `ensureWorkbook` or `restoreDirect` may already have written, the result is `failed`, yet its own message says the outcome must be checked. These are unknown outcomes and must be reported as `unknown` (WRI rules, AGENTS.md). | 1       |
| C-2 | `adapters/google/expenses/expense-sheet.ts`, `direct-checkpoints.ts` | Their tab inspectors read a missing `sheetId` as 0 for the tab, but not for the anchor marker's location. On a tab with sheet ID 0 the anchor is never seen, so the log reads as damaged. `workbook/tabs.ts` already handles this case.                         | 1       |
| C-3 | `features/account/account-maintenance.tsx`                           | Uses `<details class="more">`, but every `.more` rule targets `.more > details`, so this disclosure is unstyled.                                                                                                                                                | 1       |
| C-4 | `features/import/cash-questions.tsx`                                 | Reports its save lock but never releases it when it unmounts.                                                                                                                                                                                                   | 1       |
| C-5 | `scripts/audit/browsers/page-overflow.ts` `settleMotion`             | Counts an expired settle deadline as settled, so a page that never settles is measured mid-animation.                                                                                                                                                           | 1       |
| C-6 | `scripts/audit/reload-stability.ts`                                  | Prints "passed" and writes the report before its second browser session runs.                                                                                                                                                                                   | 1       |
| C-7 | `scripts/audit/browsers/cross-engine.ts`                             | A launch or context failure before the `try` leaves that browser open.                                                                                                                                                                                          | 1       |
| C-8 | `scripts/audit/checkpoints.ts`, `sale-closure.ts`                    | Both default to port 4201.                                                                                                                                                                                                                                      | 1       |
| C-9 | `app/session/expense/*`                                              | A save whose request may have been lost stays pending while Google does not show it, and only "Forget this device" clears it. A save Google refused before writing is already released.                                                                         | 7 (D-1) |

## Phases

Each phase is one or more commits on this branch, each passing `npm run verify` (and `npm run capture:readme` when the interface changes). Phases that change no behaviour say so; any visible change is named.

1. **Defects C-1 to C-8**, each with a test that fails before the fix where a test can reach it. Done 2026-12-07:
   - C-1 and C-2 have session and adapter tests that were seen failing before the fix.
   - C-3 and C-4 are markup and effect fixes with no new test. C-4 now follows the release-on-unmount pattern the other import screens use.
   - C-5 to C-8 were checked by running the changed audits locally. Once C-5 stopped counting an expired deadline as settled, Firefox showed `text-arrive` animations inside closed disclosures that it never starts. Those are not motion: the element is not rendered. The settle check now ignores animations on unrendered elements.

   The audit also wrongly listed `refreshView` as unused (the restore path calls it). Every dead-code claim is therefore re-checked against the code before deletion.

2. **Dead code** (about 300 lines removed):
   - the unused layout-hold module and its listeners;
   - CSS selectors that no markup renders (`.mode-row`, `.control-label`, `.cell-3`, `.screen-title`, `.matrix-scroll`, `.file-dropzone`, the old `.segmented a` rules);
   - unused tokens;
   - exports that only tests call (`readLedger`, `readCommandOutcome`, `mirrorStatements`, `forgetClientId`, `estimatedGapValue`, `ownerTablePaths`), the unused policy constants, and Apps Script era shims;
   - the always-true `compatible` parameter.

   `work-expenses-builders.ts` moves to `tests/fixtures`.

   Partly done 2026-12-07:
   - Removed `readLedger`, `readCommandOutcome`, `forgetClientId`, `estimatedGapValue` and `ownerTablePaths`, and the dead selectors outside the files another session is editing. The builders moved to `tests/fixtures/expenses/`.
   - Kept after checking:
     - `compatible` is not dead: leaving it `false` stands in for an older app version, and the dense-history audit relies on that to prove such a version refuses dense history.
     - `decimalToString` serves three test files.
     - `mirrorStatements` waited for phase 3, which replaced it with `statementTab`.
     - The two reporting-policy constants name policies the architecture cites.
   - Done later on 2026-12-07, once the other session's files had landed: the layout-hold module, its test and its listeners in `layout-glide.ts` and `use-chart-size.ts` are gone (nothing has called `holdLayout` since `db9df25`); `.cell-3`, `.screen-title` and `.mode-row` are gone from `phone.css` and `page-chrome.css`; and the tokens nothing reads (`--shadow-hero`, `--secondary`, `--tertiary`, `--ambient-a` to `-c`, `--radius`, `--radius-lg` and the alias `--duration-navigation`) are removed. Tokens the UI system accepted as part of its scale stay although nothing uses them yet: `--space-local`, `--section-gap`, `--depth-flat`, `--time-hover`, `--time-exit` and `--ease-rebound`.

3. **Domain and data layers** (about 450 lines; no change to stored data):
   - one object guard instead of twelve, and one "contains every known command" check;
   - shared `iso-date` helpers (day numbers, days in month, local today) instead of six re-implementations;
   - `euroCell`, `dateCell` and `quotedRange` sheet helpers;
   - one append-only log module shared by expenses and checkpoints, which also fixes C-2 at its root;
   - one save-result mapper in the session records and in `direct-ledger.ts`;
   - ledger-row helpers (assertion, JSON object, checked row) shared across the three row modules.

   Done 2026-12-07, no change to stored data or to any message:
   - `core/values/record.ts` owns `isRecord` and `asRecord`; `core/integrity/known-commands.ts` owns `holdsEveryCommand`.
   - `iso-date.ts` exports `daysInMonth`, `dayNumber`, `fromDayNumber` and `monthStart`. The spreadsheet serial is now `dayNumber` plus a fixed offset, so there is one calendar algorithm. `interfaces/web/app/session/local-date.ts` owns the device's local date. `app.tsx` uses `deviceToday` from it too (done later on 2026-12-07).
   - `workbook/append-log.ts` holds discovery, the checked read, setup and append for both logs. Each feature keeps its own wording and decisions. The checkpoint log also used its own copy of the Sheets endpoint, which is gone.
   - `sheets-api.ts` has `quotedRange` and `valuesUrl`. `sheet-grid.ts` has `euroCell` and `dateCell`.
   - The session records save `record` and `attach` through one `saveStatements`, and map every uncommitted outcome in one `notCommitted`. The adapter's two outcome switches stay because their inputs differ.
   - `mirrorStatements` had no production caller and the tidy path could not use it, because it writes statement tabs inside larger batches. It became `statementTab`, which both tidy writes and the adapter tests use.
   - The row modules share `demand` and `storedObject` from `row-ledger-decode.ts`. The JSON parser that `row-ledger-decode.ts` uses internally keeps its separate messages.
   - The net reduction is about 140 lines, less than the estimate, because new tests and doc comments were added alongside.

4. **Shared interface parts** (about 290 lines):
   - a `Disclosure` component replacing thirteen hand-written `.more` blocks;
   - one statement `HistoryTable`, one gain/loss `toneOf` (visible change: a zero month bar becomes neutral, as everywhere else), and one `Percent` with a chip variant;
   - one `.status-dot`, one plain-button class, merged duplicate rule sets, and leading tokens instead of raw values;
   - a `useReportedLock` hook replacing six copies of the lock effect.

   Done 2026-12-07. Each change was checked with the interaction, accessibility, reduced-motion and portfolio audits, the browser component tests and the README capture, whose images came out unchanged:
   - `shared/controls/disclosure.tsx` renders the ten `.more` disclosures with their old markup. The one in the holdings card wraps its summary differently and keeps its own markup.
   - `shared/hooks/use-reported-lock.ts` replaces four identical pairs of lock effects. `shared/ui` was at its 20-file limit, hence the two new folders. The manual-entry and backfill screens still report their lock themselves, because an unknown outcome must keep it held.
   - `HistoryTable` has its own file and serves the fund page and the holdings card. `Pill` became `Percent` with `chip`.
   - `presentation/tone.ts` owns `toneOf`. Visible change: a zero month bar and its readout are now neutral (muted), not green, as zero is everywhere else.
   - Raw line heights in eight stylesheets now use the leading tokens, with the same values. The duplicate reduced-motion reset and the repeated rule sets (`.sort-button` and `.group-toggle`; `.manual-funds`, `.backfill-phase` and `.questions-body`) are merged.
   - Kept: `.expenses-dashboard .hint`, because its higher specificity may be overriding a rule in between, and only a computed-style comparison could prove the deletion safe.
   - Done later on 2026-12-07: the two raw `1.2` line heights in `phone.css` use `--leading-tight`; its `1.15` matches no token and stays.
   - Not done, after checking: one shared `.status-dot`. Giving Activity, Expenses and Your data the toolbar's dot element would also give every row the toolbar dot's settle animation and forced-colours border, a visible change; sharing the shape through one global rule would name feature classes in a global stylesheet. The four dots look the same, so each keeps its own few lines.

5. **Scripts and audits** (about 350 lines; every check keeps its coverage):
   - the three hand-built synthetic audits move onto `runSyntheticJourney`;
   - one `trackedFiles` helper for the eight `git ls-files` copies;
   - a shared static-site server for the Playwright audits;
   - one demo-page module (frozen date, routes, ready and settled checks) and one `writeReport`.

   Done 2026-12-07, every check keeping its coverage. Closed after each named item was found in the code; the audits were run in the earlier pass, not again for the closure. One deliberate exception: `scripts/audit/health.ts` keeps its own `git ls-files -z`, because its `--compare` mode reads another checkout, which `trackedFiles()` cannot do. (each changed audit was run and passed with its previous assertion count):
   - `scripts/lib/tracked-files.ts` replaces the eight `git ls-files` copies in the repository checks and the map generator.
   - The backfill, expense recovery and dense history audits run on `runSyntheticJourney`; the dense journey passes its temporary folder as the harness directory. Its month count expected 36, which predates period-close-v1: the first statement, on 1 January 2024, closes December 2023, so 37 is right and the same before and after this phase. The audit was failing on that stale figure, outside `npm run verify`.
   - `scripts/lib/demo-page.ts` holds the amounts-shown and synthetic client ID setup and the frozen clock that the choreography, motion snapshot, reload and portfolio audits installed by hand.
   - A shared `writeReport` was dropped: each report write is already one line.
   - `screenArrived`, `SCREEN_HEADINGS` and `MOTION_SETTLED` in `scripts/lib/demo-page.ts` replace the screen-ready and motion-settled expressions that the interactions, choreography and motion snapshot audits each wrote out.

6. **Tests**: shared statement builders and browser-test setup in `tests/fixtures` (about 250 lines). Done 2026-12-07, about 300 lines fewer, with every test and fixture audit passing at its previous count:
   - `tests/fixtures/ledger-builders.ts` holds `date`, `euros`, `syntheticIsin`, `command` and `fundStatement`, which 20 unit tests and fixtures each defined for themselves. The 1,665 unit tests pass unchanged.
   - `FakeGoogle.signIn` replaces the synthetic sign-in that sessions in five tests and fixtures wrote out.
   - `tests/fixtures/browser-harness.ts` holds `syntheticRoot` and `showSetupError`, the mount and the `Synthetic setup error:` text the ten browser fixtures each repeated. The nine fixture audits and the dense history journey pass with their previous assertion counts.
   - The quick-import and sale fixtures keep their own statement builders: their fund names differ and the rendered journeys read them.
7. **Pending expense discard (C-9, D-1).** A session method re-reads the log and releases the pending command only when it is absent, returning its amounts to the editor. Expenses offers it beside the existing check, with a confirmation, and `docs/operations/work-expenses.md` records the recovery path. Done 2026-12-07:
   - The session method has three session tests covering a lost request, a received save and a failed read.
   - The rendered expense recovery audit drives the journey end to end; the request is lost before Google, and the audit now has 24 assertions.
   - The notice and the entry card share one `ExpenseUnresolvedSave` component, so both offer the same actions.
   - The three new buttons use the shared notice button feedback. Their states stay open in the interaction inventory until rendered state evidence exists.
8. **Audit timing (D-3).** Done 2026-12-07. `scripts/lib/audit-timing.ts` holds every fixed wait the rendered audits and the README capture use, named by what it waits for, at the length each used before. Waits inside browser code an audit installs (synthetic latency and in-page polling) stay with that code. The shared visit wait (500 ms) and the reduced-motion wait (700 ms) are now `untilSettled`, which ends once nothing is moving on two readings 40 ms apart and never lasts longer than the fixed wait it replaced.
9. **Design reference for agents (D-2).** Done 2026-12-07. [Design studies](../design/design-studies.md) keeps what the chart look and Portfolio composition studies compared, what the owner chose or rejected, the values behind each choice and the lessons for the next study. The two generators, the Portfolio study's audit and the two study notes were retired, about 1,500 lines of code and 136 lines of notes; the page says how to restore them from git. The Portfolio layout audit stays: the polish audit uses it.
10. **npm script names (D-8).** Done 2026-12-07. The owner chose to amend the [naming contract](naming-contract.md) rather than rename every script: `preview` joins the developer entry points, and an entry point may have sub-commands a developer runs by hand (`setup:hooks`, `setup:agents`, `test:browser`, `test:browser:install`, `preview:acceptance`). The two checks that `npm run verify` runs moved under `verify`: `typecheck` is now `verify:types` and `test:scripts` is now `verify:scripts`. No workflow named either.
11. **Decided items after the phases.** Each lands as its own change, in this order:
   - D-10, done 2026-12-07: `SAFE_CELL_LENGTH` (45,000) in `src/adapters/ledger/row-ledger-record.ts` is the one limit for new records in every row store; the monthly proposal header used 50,000, Google's own cell limit. A test pins the refusal.
   - D-4, done 2026-12-07: `src/core/expenses/expense-history.ts` holds the expense correction graph, its conflict token and the backup format, which lived in the Google adapter. Browser storage, the Google records and the session import them from there, and the adapter's own expense-sheet module is gone. Behaviour is unchanged and every test passes as before.
   - D-5, done 2026-12-07: the Fideuram value check (`reconciles` in `src/adapters/fideuram/fideuram-values.ts`) computes in exact fractions. It keeps its stated tolerance, twice the rounding error of the displayed price and rate plus one cent, so separate rounding of the bank's figures still passes. Property tests in `tests/properties/fideuram-reconcile.property.test.ts` show it accepts every value the bank would print and gives the old answer everywhere except within a billionth of the limit, where floating point could round either way.
   - D-6, dates, done 2026-12-07: `src/core/values/iso-date.ts` exports the month names, `formatDayMonth` (`28 Sep`), `utcMidnight`, `daysBetween`, `addDays`, `mondayOf` and `DAY_MILLISECONDS`. The charts, the headline, the returns grid, the expense month filter and the demo checkpoints use them in place of their own month lists and `Date.UTC` string slicing. Tests pin each helper to the old method on dates every 13 days from 1960 to 2040; every label reads as before.
   - D-6, money and figures, done 2026-12-07: `centsToEuros` in `src/core/values/money.ts` is the one display conversion from cents to chart euros, replacing five hand-written divisions in the overview data and the estimate layer. The returns grid takes each statement's month from core `reportingMonths`, the rule that names it, instead of re-deriving it from the label; a statement belongs to the previous month only when it is that month's last, so every cell stays where it was. The allocation card uses core's fund share, computed on the same exact subtotal. The month bars build their signed label once.
   - D-7, done 2026-12-07: every form field is 48px tall, the shared `--touch-target`. The base `.field` rule in `src/interfaces/web/app/styles/forms-and-buttons.css` was 44px on wider screens, while Activity, Expenses and every phone field were already 48px. The page-overflow, checkpoints, interactions, accessibility and rendered audits pass.
   - D-9, done 2026-12-07: the `Session` chain is composition (see `docs/architecture/session-split-design.md`). `SessionCore` is the one shared object; `SessionAccess`, `SessionTidy`, `SessionSync`, `SessionRecords` and the new `SessionRestore` own their fields and are handed the parts they call; `Session` wires them and keeps every public method. With owner prefixes removed every method body compares identical to the original. Evidence: the gate (1,681 tests, one new), ten synthetic journeys and the interaction audit with their usual counts, and a mutation run on the session code of 60.21% against a 59.81% baseline taken before the move. The run showed that no test asserted the guard that discards a save's read-back once a newer refresh has landed; a new test in `authentication-resilience.test.ts` now does, and fails when the guard is removed. Mutants on the readable-view timers and the organization check's stale guard still survive, as before the move.
12. **The nine questions the review left open, answered by the owner 2026-12-07.** Each lands as its own change:
   - Dense archive publisher: `publishDenseWorkbookArchive` is in `tests/fixtures/history/dense-workbook.ts`, since only the dense audit and one test call it.
   - `d3-array`: removed as a direct dependency. `d3-scale` still brings it in, and ARC-7 says so.
   - Dense history audits: `check-and-release.yml` (until 2026-12-09 `check.yml`) runs `npm run audit:dense-history` and `npm run audit:dense-browser` on the weekly schedule and manual runs. The first failed on a stale month count (it expects 37 now, as period close gives).
   - Script tests: the eight Node-runner tests moved to Vitest in `tests/scripts` (42 cases, assertion messages kept), and `verify:scripts` is gone. The Pages test has its own 60 second timeout because it shares the machine with the whole suite.
   - `format:check` is `verify:format`. The installed git hooks are shared between checkouts, so run `npm run setup:hooks` after this lands on `main`.
   - Empty ledger revisions: `applyImport` refuses a revision with no identifier. Reading stays tolerant of data saved before the rule, and the Google row store already refused empty revisions on save.
   - Typed amounts while hidden: `useMaskedAmountInput` in the privacy module masks every amount field (checkpoints, manual entry, backfill and cash questions, as Expenses already did) and pressing a hidden field shows the amounts. Percentages stay visible.
   - Activity search and sort while hidden: left as it is.
   - Checkpoint cap: the owner chose to cap total entries, after being shown that counting only active checkpoints would let add and withdraw pairs grow a log past `READ_SAFE_LIMIT` (4,500 commands), above which it cannot be read. The cap still counts withdrawn checkpoints, and the full-log message now says that withdrawing one does not free a place, where it used to tell the person to void one.

## Owner decisions

| ID   | Question                                                                                                                                                                 | Recommendation                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1  | How should a pending expense save that never reached Google be released (C-9)?                                                                                           | Decided 2026-12-07. Of the two options offered, the known-never-sent release already exists for expenses: a refusal before any write answers `not-saved` and clears the pending save. Phase 7 adds the other, a confirmed discard: after a fresh read shows the save absent, the person may discard it and keep the draft. A late append then appears as a correction conflict, which the log already handles. |
| D-2  | What should happen to the unrun design-study generators (`chart-look-study*`, `portfolio-layout-study*`, about 1,500 lines)?                                             | Decided 2026-12-07: they serve agents, not CI. Phase 9 consolidates the design knowledge they and the design documents carry into one reference written for agents, then retires the generators.                                                                                                                                                                                                               |
| D-3  | Replace fixed waits in the rendered audits (about 100) with settled checks?                                                                                              | Decided 2026-12-07. Phase 8 moves every wait into one shared timing module with today's values. Only the shared visit wait and the reduced-motion wait become settled checks, capped at their current length.                                                                                                                                                                                                  |
| D-4  | Move expense domain rules (history graph, conflict token, backup format) from the Google adapter into `core/expenses`?                                                   | Decided 2026-12-07: yes. Browser storage stops importing the Google adapter; the app behaves the same. |
| D-5  | Make the Fideuram import reconciliation exact (whole-number cross-multiplication) instead of floating point?                                                             | Decided 2026-12-07: yes, in whole cents, with an explicit documented tolerance for rounding differences between the bank's figures in place of floating point's accidental slack. |
| D-6  | Move date, month-name and compact-euro formatting used by the interface into `core/values`, and allocation shares and the returns-grid month rule onto the core figures? | Decided 2026-12-07: yes, with tests that pin today's results first; any changed edge case is reported before it lands. |
| D-7  | Unify the field heights (44 px desktop fields vs 48 px Activity and Expenses fields)?                                                                                    | Decided 2026-12-07: the owner left the choice to the implementer. 48 px everywhere, the size that already suits touch. |
| D-8  | Settle the npm script names outside the naming contract (`typecheck`, `preview`, `test:browser`, `test:scripts`, `setup:*`)?                                             | Decided 2026-12-07: fix them, by amending the naming contract for the developer entry points' own sub-commands and renaming the two checks `npm run verify` runs (phase 10).                                                                                                                                                                                                                                                                                                                              |
| D-9  | Replace the six-level session inheritance chain (`Session` to `SessionCore`) with composition?                                                                           | Decided 2026-12-07: yes, as the last item of this pass, after D-4 to D-7 and D-10, so it gets full attention: it is the write path. |
| D-10 | Make the monthly row cell limit 45,000 like the other row stores (it is 50,000)?                                                                                         | Decided 2026-12-07: yes for new writes; reading stays tolerant. A monthly header between 45,000 and 50,000 characters, which needs a portfolio of over 200 funds, is now refused before anything is written. |

## Coordination

Another session had uncommitted interface and motion changes in the main checkout when this branch started, including `layout-glide.ts`, `tokens.css`, `phone.css`, `page-chrome.css`, `app.tsx` and `app-chrome.tsx`. Phases that touch those files wait until that work lands on `main`, then rebase onto it, so neither session overwrites the other.

## Not verified

The recovery and append-log changes are proven with synthetic tests only, not against real Google. The interface changes are checked in the local rendered audits, not on physical devices.
