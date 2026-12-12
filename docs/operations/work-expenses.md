# Work expenses: implementation and acceptance

Date: 2026-11-05

Status: Implemented locally under the owner's explicit tracker implementation request. Automated and local production-renderer evidence is recorded below. Live expense writes to Google, physical-device and screen-reader acceptance remain separate and unverified. No legacy workbook was imported or modified.

## Product and user journey

Expenses is a peer of Portfolio, Import and Your data in the existing responsive navigation. Portfolio retains its investment narrative and calculations. Both features use the same shell, privacy choice, visual tokens and Google connection. The tracker does not require a portfolio statement.

The tracker records costs incurred because of onsite work, so the owner can understand how those costs reduce earnings available for other uses. Home meals are not work expenses. The app does not infer income, take-home pay or a leftover-earnings amount from portfolio data; an income model would require a separate scope and agreed period.

The bento hierarchy follows record a day, review the week, understand the pattern. The five-field editor and its week context lead: Outbound commute, Lunch and Inbound commute are the routine entries; Dinner and Other expenses form a clearly labelled optional group. The three averages, annual actual/estimate, disclosed category analysis and browsable record follow. Phone cards reflow in the same order; secondary setup guidance follows the demo rather than displacing the editor. Date selection, displayed week and reporting year have visible independent scopes.

Today, previous/next day and a date picker support entry and backfill. Previous and Next step one calendar day, so weekend days can be viewed; on a weekend two buttons jump to the previous and next workday. Future dates and weekends can be inspected but cannot receive confirmed expense writes. No costs today fills an empty draft's three required fields with zeroes and leaves optional fields blank; Save remains explicit. Days with missing commute or lunch entries and no optional costs can be saved with a clear Needs review state. Entering Dinner or Other expenses, including explicit zero, is sufficient to save a complete day without filling routine blanks. Optional blanks never trigger that state. Navigation and app updates protect dirty drafts and unresolved writes. Reload recovery is provided for uncertain submitted commands, not ordinary unsaved drafts; the browser warns before leaving an unsaved draft.

Under the owner’s incremental-entry direction (2026-11-15), filling previously blank categories on an existing day saves directly through the explicit Save added expenses action. Replacing or clearing any saved amount, including zero, requires a correction preview and confirmation. Mixed additions and corrections are reviewed together; the preview shows changed fields only. Conflict resolution still requires review of all five fields. Clearing every amount explicitly changes a past day to no work. Prior saved versions can be inspected and reused as a new reviewed correction; original records remain in history. Concurrent same-day versions require explicit selection, review and resolution. Privacy hides readouts and alternate representations; editing requires an intentional reveal. Reduced motion retains immediate state feedback and all functionality.

Hide amounts retains the editor's five fields, optional group, date controls, footer and action layout. Inputs display a constant mask in read-only mode instead of their private values; revealing them restores the same draft. New saves, corrections and previous-version recovery require visible amounts, while checking an existing uncertain command remains available. Category tracks retain their geometry with neutral masking. Currency readouts reserve an intrinsic footprint from a fixed public maximum supported EUR string, not a hidden value or its length; this preserves wrapping across privacy changes without copying private figures into hidden sizing text or imposing fixed card heights. Zero-specific badges retain their layout slot but are hidden from visual and accessible output while amounts are hidden.

## Versioned reporting choices

`work-expenses-v3` is the canonical implementation in `src/core/expenses/work-expenses.ts`. On 2026-11-05 the owner clarified that the tracker measures the cost of working in the city rather than at home, and explicitly selected both Dinner and Other Expenses as optional. The subsequent owner request allows either optional cost to close the day on its own, including explicit zero. This supersedes v2's optional-only partial classification and v1's requirement to fill all five fields. Historical optional-only days are reclassified for reporting; saved blanks, commands and backups are not rewritten. Averaging-method choices remain visible and selectable; the optional-field clarification does not imply approval of every reporting preference. No private legacy formula is executed.

| Metric / state | Implemented definition |
|---|---|
| Recorded workday | Either Dinner or Other expenses has an amount or explicit zero, or all three routine fields (Outbound commute, Lunch and Inbound commute) have amounts or explicit zeroes; remaining blanks stay blank |
| No onsite work | All five amounts blank on a past weekday within tracked history; this describes tracked onsite work, not employment or leave status; a saved all-blank correction is retained as evidence |
| Partial day | At least one routine amount is entered, a routine field is blank and neither optional field is entered |
| Tracked history | Begins at the earliest recorded date, including a retained all-blank correction; dates before coverage are labelled Before tracking |
| Average daily | Sum of every entered cost, including optional extras, on eligible workdays through Today divided by their count; optional blanks do not exclude a day, required zero-cost workdays count, partial days do not |
| Average weekly: completed periods | Mean recorded total for past Monday-Friday weeks wholly within the selected year and tracked coverage; at least one fully recorded day, no partial days |
| Average monthly: completed periods | Mean recorded total for completed calendar months wholly within tracked coverage; at least one fully recorded day, no partial days |
| Typical-week alternative | Unrounded daily ratio multiplied by five |
| Typical-month alternative | Unrounded daily ratio multiplied by the selected year's weekday count divided by twelve |
| Total yearly | All known amounts in the selected calendar year through Today, including partial entries; missing-field coverage is shown |
| Yearly projection | Unrounded daily ratio multiplied by the selected year's Monday-Friday count; labelled estimate, without holiday/leave adjustment |
| Missing report baseline | Dash with explanation; no invented zero or eligible period |
| Unresolved conflict | Disputed day remains separate; affected week/year totals and metrics are withheld until review |

Cross-year weeks are excluded from completed-week averages rather than assigned arbitrarily; each expense still belongs to its actual calendar year. No-work-only periods do not become recorded zero-cost weeks/months. Expense amounts are nonnegative exact EUR cents; overflow makes a result unavailable. Ratios round half-up once to cents, including scaled estimates, rather than scaling an already rounded daily figure. Date arithmetic is pure civil-date arithmetic. The app supplies Today from the device's local calendar date; a selected date and draft are not reassigned at midnight.

An unentered Dinner or Other expenses remains stored as null rather than a manufactured zero. The shared `expenseEntryStatus` helper owns completeness for daily classification, totals, period eligibility, review filtering and presentation. Missing routine fields remain partial only when neither optional field has an entry; use explicit zero when no applicable cost was paid. Existing records and backups keep their original values, checksums and schema. They are reclassified under v3 when read; no financial rewrite or re-import is required. Broader categorisation, weekend expense entry, budgets and general legacy import remain outside this implementation.

## Google workbook and compatibility

Expense persistence uses the existing authenticated `drive.file` route and user-owned FolioDash workbook. No additional credential, scope, cloud resource or hosted service is introduced. The portfolio row format stays schema 1. Expense commands use their own version 1 checked append-only log, separate from portfolio records.

An explicit first save atomically creates a hidden expense log, typed header and ownership metadata. Name collisions preserve unowned tabs. Discovery follows the metadata when an owned tab is renamed. An anchor on the portfolio ledger detects deletion of the expense log even on a fresh device; missing or ambiguous ownership stops writing. Generic generated-view writes cannot target an expense records tab.

Each command has its own id, date, exact five amounts and expected per-day revision. Checksummed payloads retain every correction. Independent-day saves coexist. Same-day branches preserve all versions and yield a conflict token covering the current versions; a reviewed resolution must acknowledge that token. Financial reports never select an arbitrary branch. There is no claim of a Google compare-and-swap lock: another write can arrive after an acknowledgement, and later reads must surface any resulting branch.

Unknown append outcomes retain the original immutable request, including across reload. Checking an outcome reads the original command and does not append again. When a request was lost before it reached Google, every check answers that the command is not visible, so the save would stay unresolved. Since 2026-12-07 the notice therefore also offers **It never arrived**. After the person confirms, the device reads Google again. It discards the unresolved request only if Google does not hold it and still holds every correction known on this device, and the request's amounts return to the form to be saved as a new entry. If Google holds the request, or cannot be read, the request is kept and the person is told why. A lost request that still lands later is a second version of that day, which the history reports as a conflict to resolve; nothing is silently doubled. Setup failure before a command was submitted is distinguished from an uncertain append. A confirmed financial save and a failed readable-view rebuild have different UI messages. The readable Work expenses view contains real dates, numeric EUR values, meaningful blanks, weekly totals and canonical annual recap figures as of the supplied Today.

Existing portfolio clients do not write expense commands. Their portfolio-only device copy is not a complete expense backup. New code maintains a separate workbook-bound checked expense copy and discloses recovery coverage in Your data. A known cached correction cannot disappear from a later read without stopping writes and preserving the cache. A fresh device cannot prove that an otherwise valid tail was removed before its first observation; checksums do not prove completeness against an unobserved past.

## Export and recovery

Your data offers a versioned JSON expense backup containing every command, retained correction and unresolved branch with a checksum. File selection validates and previews coverage without writing. An explicit checkbox and Restore action publish the full history atomically into a verified empty expense store. An absent store is created with its records in one batch; an existing valid store with zero commands receives one append without clearing or recreating its header or ownership markers. Existing nonempty or damaged histories are refused, and portfolio data is preserved. This recovery does not merge histories or overwrite a working expense store.

The restore screen explains each unmet requirement: Google connection, expense-record check, confirmation, existing history or an unresolved operation. Connect and check expense records preserves the selected file and consent while establishing readiness. Failed reads show their reason and a check action instead of leaving Restore silently disabled. Concurrent background and explicit checks share one in-flight read; a connection failure does not discard the selected backup or known device history.

A lost recovery response is reconciled against the original commands, including legitimate later additions. It is never blindly resubmitted, including after reload. Backup selection cannot replace an unresolved recovery request. Old or altered backups that omit locally known corrections cannot silently replace the device copy. In-flight replies after Forget this device cannot repopulate forgotten data. Forget clears both feature copies and pending requests; the Google workbook is untouched.

Consented workbook restoration includes cached expense correction history when a missing workbook is replaced, including spending-only accounts. Portfolio figures still exclude original bank-source statements from their existing device copy, as disclosed before restoration. The two feature recoveries are separately confirmed: a failure after portfolio restoration reports that partial result rather than declaring the whole workbook restored. Unknown expense outcomes block workbook recovery until checked.

## Scope and boundaries

- The tracker covers onsite work costs on Monday to Friday, with five fixed categories: Outbound commute, Lunch, Inbound commute, Dinner and Other expenses. Custom categories, labels, advanced filters, budgets, bank connections, weekend tracking and wider spending analysis are out of scope.
- Dates are date-only and amounts are exact EUR cents, through the shared date and money primitives. Spending is never a portfolio cash movement and never changes a performance calculation.
- A confirmed zero and an unentered amount are different. Working does not imply paying for transport or food, so a blank is never turned into a zero, in storage, tables or charts.
- Calculations live in the pure domain model (`src/core/expenses/work-expenses.ts`). Readable tabs are projections of confirmed records, not a second authority, and no independent spreadsheet formula repeats a calculation.
- The portfolio ledger stays schema 1. Expense records are never added to it and its validation is never relaxed to accept them. A workbook with expenses but no statements is usable, and no statements never means no data.
- Existing workbook safeguards: a new workbook carries the ledger header in its creation request, followed by a header read-back. An older incomplete or unrecognised ledger is refused, not repaired or adopted by name. Generated views carry sheet-scoped developer metadata with the key `foliodash.view`, so visible names can change. An unmarked tab, including one from an older build, is preserved, and a new view takes the next free numbered name such as `FolioDash (2)`. Duplicate or ambiguous markers, and any attempt to target the ledger, are refused before the write. Markers prevent accidents; they are not a security boundary.
- Nothing here copies the legacy spreadsheet's formulas. Its totals were inconsistent in places (some blocks left out Other expenses, some weekly totals were text), so every metric is checked against independently calculated examples. Reading the legacy workbook is read-only and importing it needs its own consent.

## Day meaning and save state

Day meaning and save state are independent. A saved partial day still needs review, and a complete unsaved draft is not part of any report. The account source chip describes the connection and stands for neither.

| Day meaning | Shown as | Amount treatment |
|---|---|---|
| Empty current weekday | Not entered yet | No zero total; entry prompt |
| Entirely blank past weekday inside tracked history | No onsite work | Explicit text, not a zero-cost workday |
| Recorded workday | The recorded total | Includes EUR 0,00 for explicit zeroes |
| Partial day | Needs review, with the missing-field count | Recorded so far; no guessed total |
| Empty future weekday | Future date | May hold an unsaved draft; no confirmed future spending |

Dates before tracked history are labelled Before tracking, never inferred as no work. A missing, corrupt or unreadable stored record is a data-access problem, never evidence of a blank day. Today stays open until it is past under the date-only local-date policy, which lives in the canonical model.

| Save state | Feedback and permitted action |
|---|---|
| Unchanged | No unsaved warning and no write on navigation |
| Edited draft | Unsaved changes beside the action; reports still use confirmed records |
| Saving | Real progress, duplicate submission prevented, draft retained |
| Saved | Shown only after authoritative acknowledgement and read-back |
| Known not saved | The reason, values retained, the supported recovery action |
| Outcome unknown | Checking the outcome; the same command is reconciled before any retry |
| Saved, view unavailable | The entry is saved; the view can be rebuilt safely |

## Entry and review rules

1. Opening Expenses shows Today with a real date and either the stored entry or an untouched form. A fresh form has no zero placeholders and creates no records.
2. Every field has a permanent label, EUR context and a visible difference between blank and an entered 0. Typing keeps editable text. Enter and Tab never save the form.
3. With blanks remaining, the draft total reads Recorded so far, not a daily total. Zero counts as filled. Saving does not advance to another day.
4. Date controls sit outside the field tab sequence, keep focus on the activated control and announce the new date. A date change never saves.
5. Leaving a changed draft (another date, report year or route) offers Keep editing, Save, or Discard, and only for changed drafts. A draft survives authentication failures. Financial writes are never queued offline.
6. Opening an existing day fills every stored field exactly. A correction previews changed fields and keeps the previous revision. There is no silent last-write-wins across devices.
7. Clearing the last amount of a saved day changes its meaning to no work, so it is an explicit correction with a review of that consequence and a recovery path, never an incidental blur.
8. A partial day is reviewed in the original five-field editor with its missing fields named. Filling a field, entering an explicit 0 or recording an exception follows the domain policy, and no generic Dismiss makes a financial ambiguity disappear.
9. Incomplete days use calm "Needs review" language and keep the entered evidence. Ordinary omissions are not styled as danger.
10. The privacy choice covers readouts, chart annotations, table alternatives and screen-reader output. Editing an existing amount while hidden needs an explicit Show amounts to edit step that keeps the draft. Masking never leaks a value through an accessible name, tooltip or chart table.
11. Motion supports orientation only: amounts and chart geometry are never tweened, nothing implies a save before it is confirmed, a busy indicator follows the real operation, and reduced motion keeps every state change and its text. Feedback follows the shared [interaction system](interactions.md).

## Evidence and remaining acceptance

Verification on 2026-11-05: `npm run verify` passed with 712 tests across 55 files, type checks, strict lint, repository/contributor/punctuation policies and production/PWA/retained Apps Script builds. The final production Chrome rerun passed all 36 layout and interaction assertions. Independent calculation, storage/session and rendered-UI reviews informed fixes before this passing run; they are not live-provider acceptance.

Restore follow-up on the same date: a selected valid backup could leave Restore disabled with no reason in device-copy mode or after a failed expense read; an owned empty log was also treated as populated. The connection/check action, visible blocked reasons and verified-empty-store recovery above fix those cases. `npm run verify` passed with 721 tests. A separate production-renderer harness passed 23 assertions across fresh synthetic absent-store, initialized-empty and lost-response profiles, using the real file input, confirmation, app/session and checked storage against FakeGoogle. It exercised a 220-command backup, retained file/consent through a failed read and reconnect, preserved portfolio records, refused populated history and checked an unknown response without re-appending. This is not a live Google write test. The session probes are `/tmp/foliodash-restore-browser.mjs` and `/tmp/foliodash-restore-bootstrap.ts`, outside the repository and containing synthetic data only.

Optional-cost and privacy follow-up, 2026-11-05: the exact tracker change passed `npm run verify` in an isolated snapshot with 727 tests; concurrent work on build tooling was excluded from that snapshot. Synthetic production Chrome checks passed 29 optional-cost/onsite journeys and 240 privacy assertions across normal and maximum amounts, conflicting days, validation errors and correction review at 320/390/760/1440px, light/dark and 100%/200% text. Card/control/readout rectangles and scroll positions remained within one CSS pixel across hide/reveal. An independent 24-check probe additionally verified the same five input nodes, constant masked DOM values, read-only state, no private amounts in the accessibility tree, neutral category widths and exact draft restoration. The probes are `/tmp/foliodash-optional-city-check.mjs`, `/tmp/foliodash-expense-privacy-check.mjs` and `/tmp/foliodash-independent-expense-privacy.mjs`; results and any screenshots remain outside the repository. New core and adapter regressions prove optional blanks qualify for averages, paid extras are included and readable-view rebuilding does not change stored command rows or backup bytes. These checks do not prove physical-device or live Google behaviour.

Optional-only completion follow-up, 2026-11-05: `work-expenses-v3` passed `npm run verify` with 757 tests across 58 files. Canonical cases cover Dinner-only, Other-Expenses-only, explicit optional zero, mixed incomplete routine/optional entries, blank preservation and independent daily/weekly/monthly/projection expectations. A checked adapter case verifies recorded-day labels, averages and unchanged log/backup bytes. A fresh production Chrome profile with simulated Google responses passed Dinner-only completion, Save day, save/read-back, preserved blank routine fields and a 320px layout without overflow. No real Google write or physical-device acceptance was performed.

Automated evidence uses synthetic data only:

- Canonical numeric/date cases cover zero-only and partial-only records, all categories, cross-year/week/month boundaries, leap years, rounding and overflow.
- Storage cases cover atomic setup/recovery, lost acknowledgements, command replay, stale revisions, same/different-day concurrency, explicit branch resolution, corruption, marker/name collisions, deleted-log detection and readable values.
- Device/session cases cover workbook binding, forgotten accounts, in-flight and stale reads, pending-write/recovery reload, rollback detection, full history export, spending-only and combined portfolio/expense restoration.
- Entry-boundary cases preserve blank versus zero, Italian amount parsing and meaningful draft changes. Repository types, lint, dependency boundaries, builds, PWA checks remain required through `npm run verify`.

Local production Chrome checks exercise the real renderer with the labelled in-memory demo at 320, 390, 760 and 1440 CSS pixels in light/dark, reduced motion and 200% root text. They cover navigation targets, form/amount overflow, zero/partial saves, draft guards, correction review, previous-version recovery, privacy reveal, keyboard interaction and the four main destinations. Browser probes and screenshots live outside the repository; they are session evidence rather than a committed browser CI suite. The production demo writes only to component memory and is visibly separate from private records.

Not verified by those checks: real expense Google authorisation, provider metadata persistence/quotas/latency, actual two-device Google races, physical phone keyboard/smoothness, screen-reader wording and Firefox/WebKit support. No migration or live private-data write was performed. Those release gates keep their scope under the [web quality contract](web-quality.md).

API references checked during implementation: Google's [batch update contract](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate), [values append](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append), and [developer metadata guide](https://developers.google.com/workspace/sheets/api/guides/metadata). These explain the protocol; the synthetic adapter tests do not substitute for real-provider acceptance.

## Dashboard and editor refinement, 2026-11-06

The owner's expense UX/UI review of 2026-11-06 is implemented. Desktop now leads with the annual recap and grouped averages, then the editor and compact week panel. Mobile visually prioritises entry/week before the static report cards. The reporting-year control is separate from the selected day/week. Required and optional fields stay directly accessible, with container-based reflow, shorter copy and a shared primary save/reveal position that preserves the privacy footprint. Empty connection feedback no longer creates an empty warning, and cached mode offers an explicit reconnect action. Core reporting, optional-only completion, exact cents and commit/recovery paths are unchanged.

Verification record:

- Revision/build: commit containing this entry; local production build, 2026-11-06.
- Capability: expense hierarchy, responsive data visibility, daily/correction entry and privacy-preserving action layout.
- Environment/dataset: fresh headless Chrome profiles, service-worker bypass, signed-out demos and synthetic cached expense states; normal, maximum supported amounts, conflicts, validation errors and correction review. No live Google or personal financial data used.
- Method: `npm run verify`; `npm run capture:readme`; expense entry/correction/reclassification browser checks; light/dark layout at 320/390/760/1440px and 200% text; privacy geometry/scroll comparison and accessibility-tree inspection; established six-screen UI/interaction suite.
- Result: PASS. 767 tests across 59 files; 29 expense-flow assertions, 245 privacy/layout/accessibility assertions and 168 broader UI assertions passed. Five ordinary production README captures completed with their original framing/integrity rules. Desktop light/dark and mobile expense renders visually inspected. The visual review reduced the reporting type/padding after the original composition exceeded the capture frame; no integrity check was relaxed.
- Evidence: ignored synthetic captures in `dist/readme/`; `/tmp/foliodash-expenses-redesign-verify.log`, `/tmp/foliodash-expenses-redesign-flow-results.json`, `/tmp/foliodash-expenses-redesign-privacy-results.json`, `/tmp/foliodash-expenses-redesign-ui-results.json` and `/tmp/foliodash-expenses-mobile.png`. Temporary files are local evidence, not durable CI artifacts.
- Limits: physical Android/Apple keyboard/touch, Firefox/WebKit, screen-reader use and live Google expense saving/reconnection remain unverified for this change. Accessibility-tree assertions do not replace screen-reader acceptance. No hosted-revision verification is claimed.

## Incremental entry refinement, 2026-11-15

The owner requested direct additions throughout the day and a cleaner, animated editor. The interface now distinguishes additions to saved blanks from changes to existing values. This changes presentation consent only: each explicit save still submits the complete five-field command against the saved revision, retaining history, conflict detection and uncertain-outcome reconciliation. No calculations, storage schema or Google integration changed.

The editor uses tighter grouping, softly highlighted entered/focused fields and a compact total/save area that stays above mobile navigation while a draft is dirty. Secondary actions sit outside that area; No costs appears only for an empty draft. Correction review shows only changed categories, moves keyboard focus to its heading, restores focus on Keep editing and uses shared Presence entry/exit motion. Conflict resolution retains all categories. Field/state transitions, date/form arrival and status feedback use shared motion tokens. Financial figures update immediately; privacy and reduced motion remain immediate.

Local evidence uses synthetic data only:

- Production build, web/scripts TypeScript checks, changed-file ESLint, repository/source-inventory/punctuation checks, Pages/PWA/retained Apps Script checks passed.
- 52 focused expense tests passed, including additions to saved blanks, explicit zero, replacement/clearing and formatting-only edits.
- The production Chrome interaction audit passed 43 journey assertions and 553 control samples across 18 states. New regression assertions prove a blank category on a saved day saves directly and an existing-value correction shows one changed row. Source inventory was regenerated and reviewed; unvisited pending/error/conflict/provider states remain OPEN.
- A local synthetic Chrome probe passed 24 assertions at 320, 390 and 1440 CSS pixels with 100%/200% root text: no horizontal overflow, identical field/save-area geometry across privacy changes, masked read-only inputs and no form animation with reduced motion. Light-mode phone/desktop and dark-mode phone captures were inspected outside the repository.
- The first full-workspace run was blocked by an existing contributor alias, test compilation/lint errors and two workbook-restoration regressions. The owner subsequently authorised fixing those blockers and pushing. The follow-up below records the fixes; no check was disabled or weakened.

Not verified: live Google expense writes, deployed revision, physical-device keyboard/touch, screen-reader and other browser engines. No private data or live workbook was used.

## Workbook recovery follow-up, 2026-11-15

An automatic expense refresh could see the replacement workbook before expense recovery completed and clear the old device copy as if this were an ordinary account/workbook switch. The explicitly confirmed workbook recovery now binds and preserves that copy before publishing the replacement connection. It invalidates older reads, persists the retained commands against the replacement and blocks new expense entry until recovery is checked. Failed preflight reads and refused authentication preserve the copy across later checks and reload. Ordinary account/workbook switches still clear the old copy; Forget still clears it and invalidates outstanding reads.

A failed preflight expense read is known not to have submitted a recovery write and now reports not-saved. Writes with uncertain outcomes retain the original pending recovery and use read-only reconciliation as before. Regressions exercise automatic refresh after portfolio restoration, spending-only restoration with expiring access, retained cache contents, replacement binding across reload, blocked entry before recovery, successful explicit retry and Forget. Existing account-isolation and lost-response tests remain required.

The previously in-progress ledger fixes are also included after review: nested ledger input and malformed commit/header/timeline shape validation, exact stored dates, correct spreadsheet letters beyond Z and restoration after an interrupted row tail. The latter retains the interrupted evidence and computes new snapshot references from the actual stored row offset. A synthetic Google regression verifies read-back and preserved rows. These changes do not alter canonical financial calculations or schemas.

Final local checks for this combined change: `npm run verify` passed all 898 tests in 72 files, all TypeScript targets, strict ESLint, repository/contributor/punctuation checks, Pages composition tests, production build, PWA and retained Apps Script verification. `npm run audit:dependencies` reported zero vulnerabilities. The final production interaction audit passed 43 assertions and 553 rendered-control samples. These are local synthetic results; CI/deployment and real-provider/device acceptance remain separate.
