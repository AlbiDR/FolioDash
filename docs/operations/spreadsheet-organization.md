# Spreadsheet organization

How the Google workbook is kept readable and consistently maintained as well as serving as storage: the generated views, the **Organize your data** action, Bank tab consolidation, automatic maintenance and legacy summary migration, followed by the safety gates required before any normalized statement format could be written. This refines FD-017 and FD-019 presentation and the FD-020 generated-tab safeguards. It changes no financial definitions, source-retention decision, record schema or access scope.

Status: **Readable views, Organize your data, Bank consolidation, automatic maintenance and summary migration (organization version 4) are implemented and checked with synthetic providers only (2026-11-09). The normalized statement writer is a proposal: nothing is implemented or enabled. Live Google, the maintainer's workbook, two-account, simultaneous-device and physical-device acceptance were not performed.**

## Readable workbook

The portfolio tab includes a workbook guide, latest totals, holdings and dated statement history, using the canonical `computeMetrics` results. Work expenses retains its daily entries, explicit partial/conflict states, weekly spending and annual recap, using the existing expense projection. Bank tabs retain their statement positions and existing typed date, amount, quantity, price and rate rules.

Generated views share Arial 10, navy headers, alternating pale rows, wrapped text, aligned numbers, explicit number formats, fitted column widths and automatically sized rows. Long portfolio and expense notices span the report width. Holdings and daily expense ranges have filter controls; bank source sections keep their existing subtotal structure. These are formatted ranges with basic filters, not Google named Table objects. Near-top table headings freeze with their preceding rows; deeper bank and portfolio tables freeze only the first two rows to avoid an oversized frozen pane.

Order and colours are maintained whenever a readable view is written:

1. Portfolio: navy.
2. Work expenses, when enabled: teal.
3. Bank statements, newest date first, in a workbook that still has their tabs: blue.
4. Other personal tabs, retaining their relative order.
5. Hidden portfolio, enabled expense and checkpoint records: grey. One that someone made visible is hidden again.

Technical records receive readable headers, fixed widths and one frozen header row. Their values, checksums, append history and concurrency named ranges are preserved. Organization never deletes record rows, financial tabs or other personal tabs. Source-backed Bank duplicates can be consolidated under the policy below; unrecognised contents are preserved. Old Bank tabs go only when the person ticks that they may (see The lean workbook).

## Organize your data

Your data offers **Organize your data** as one of its tasks and describes its scope before the click. The task says "To do" while the sheet is not in its folder, while several FolioDash folders exist, while there are statements and no archive for them, or while the organization needs attention.

1. The action reads and validates portfolio history and sources, and checks the expense store.
2. It submits all rebuilt views, formatting and ordering in one Sheets `batchUpdate`. Damaged or unavailable history stops the action before layout submission.
3. Expense history is not initialized by maintenance. Statementless months remain explicitly counted.
4. After a successful rebuild it writes the spreadsheet's tag again, in case that failed when the file was made, puts the file in its folder, completes the statement archive and makes a backup if anything changed (see below).
5. If the response is lost, the result is reported as unconfirmed. Repeating a derived-view rebuild is safe; this is not permission to retry financial commands.

Ownership rules:

- Sheet-scoped developer metadata is the ownership authority, including after a tab is renamed.
- An unmarked tab with the canonical title is adopted only when a formula-preserving read matches the generated values or a retained source representation. Comparison ignores leading and trailing display whitespace and trailing empty cells and rows; it does not ignore changed values or formulas.
- A differing tab stops the batch and is named in the result, with instructions to rename it in Google Sheets to preserve it before regenerating. Conflicting unmarked contents are left for review.
- Multiple ownership markers stop the batch unless they belong to source-backed Bank views and all copies match retained or generated contents. No numbered fallback view is created.
- The application does not infer authority to erase a tab from its name alone. Work-expense record initialization keeps its separate safety behaviour when an unrelated tab occupies the records title; maintenance never initializes records.

## Bank consolidation

Consolidation of verified, rebuildable Bank views is authorized (2026-11-09). It does not authorize financial-record deletion or changes to original evidence.

For every Bank date with a retained, validated SOURCE record, the writer considers its canonical tab, numbered variants and ownership-marked view.

1. One batched formula-preserving read checks all candidate contents against the current typed display and the retained raw source display.
2. It prefers a verified canonical original, adopts its ownership marker if needed, and deletes redundant verified copies.
3. A single ownership-marked generated copy may be replaced even when its values are stale: ownership already permits rebuilding that view. Multiple marked copies require content verification before any consolidation.
4. A lone owned numbered view is renamed to its canonical title. Personal names on other owned views remain unchanged.
5. Consolidation, renaming, formatting and the full-layout completion marker are submitted atomically. Financial rows and predecessor named ranges are untouched.

The checked SOURCE record is the recovery path: **Organize your data** reconstructs the view. This is recovery of derived presentation, not restoration or replacement of financial history. Unmarked changes, formulas or extra data that do not match a retained or generated representation are never deleted; the result reports preserved candidates. A conflicting canonical title stops the batch. A lost response remains unconfirmed; the next maintenance run reads existing ownership and contents before doing anything else.

Bank presentation:

- Leading and trailing whitespace and non-breaking edge spaces are trimmed, and headings use the parser's canonical column labels.
- Alignment follows column meaning, not a source cell's text or number encoding: text and identifiers left, subscription dates centre, numeric fields right, with middle vertical alignment. Identifiers stay text even when a source stored them as numbers.
- Price precision is three decimal places; average carrying price is four. The source's raw strings and formats remain exactly as retained in SOURCE records.
- Filled header styling spans the full data range, including blank heading cells.

## The FolioDash folder

Implemented 2026-12-27 and checked with synthetic providers only. The Drive calls it uses were proven on real Google with made-up files; two devices, interruptions and older app versions on real Google were not.

1. The folder is an ordinary Drive folder named `FolioDash`, found by its tag (`foliodash` = `folder-v1`), so it may be renamed or moved. The spreadsheet's own tag has another value, so an older app never mistakes the folder for it.
2. A spreadsheet the app has just created on connection is put in the folder at once. If that fails, the connection still succeeds.
3. A spreadsheet that already existed is moved only when the person presses **Organize your data**, which says so beforehand. Automatic maintenance never moves it. A spreadsheet that is never moved keeps working. One restored into a new spreadsheet is moved the same way.
4. The move changes only the file's place: its ID, link, records and tags stay. It runs after a successful organization, and a move that fails never undoes or hides that organization.
5. Every run looks first. A run that was cut short continues, a repeated one writes nothing, and a lost answer is settled by reading, never by sending again blindly. When two devices each make a folder, both keep the oldest, and the later one puts its own new, empty folder in the trash.
6. When several tagged folders exist and the spreadsheet is in none of them, the person chooses one. A folder that already holds the spreadsheet is always the right one.

## The statement archive

Implemented 2026-12-27 and checked with synthetic providers only; not tried on real Google in the app.

1. The archive is a second spreadsheet, `FolioDash statements`, in the FolioDash folder: one readable page for each retained bank statement, equal to the Bank tab older versions made. It is found by its tag (`foliodash` = `statements-v1`), so an older app never takes it for the portfolio.
2. Nothing reads it: no calculation, check or import. The hidden records stay the authority, and the archive can be deleted and made again from them. A failure never affects a save or an organization.
3. For a portfolio that already existed it is made only by **Organize your data**, which says so beforehand and shows "To do" until then. A portfolio that starts empty gets it by itself with its first statement.
4. Once it exists, a save adds its page after the quiet period. The first connection of a visit looks for pages that are missing or old and adds them. Nothing makes a new archive in the background for an existing portfolio.
5. Each page carries the save it was made from in the same atomic batch (`foliodash.page`), so a replaced statement renews its page and a page that is current is never written again. Pages are written in groups of 20, and a group counts only after it was read back equal.
6. A lost answer is settled by looking. If two devices each make an archive, both use the oldest and the later one puts its own new, empty file in the trash. With several, the oldest is used without asking, because nothing depends on it.
7. The page of a deleted statement stays in the archive, as a Bank tab it had stays in the workbook. Months without a retained statement have no page and are counted in the answer.

## The lean workbook

Implemented 2026-12-27 and checked with synthetic providers only; not tried on real Google in the app.

1. A new statement adds no Bank tab to the portfolio workbook once the archive exists, and never to a workbook without such tabs. Its readable page goes to the archive only.
2. A workbook that has Bank tabs and no archive goes on as before: each statement gets its tab, and one that is missing is rebuilt on connection. Nothing changes by itself.
3. With an archive, the Bank tabs that are left are no longer rebuilt by **Organize your data**. A tab still follows its own statement when that is replaced.
4. **Organize your data** offers to remove them with a tick that is off, says how many there are, and is asked again for every press. Without the tick none is removed.
5. With the tick the order is: organize, folder, archive, backup, removal. Without a complete archive and a checked backup that holds the current records, nothing is removed and the answer says why.
6. A tab goes only when a retained statement is behind it, its archive page is read again and says the same, and the tab holds exactly the generated or the original values under the name the app gave it, with no note, no chart and no formula in a tab of the person's own that names it. Every other Bank tab stays, and the answer names the first eight.
7. Tabs are compared and removed 40 at a time. A lost answer is settled by looking once, never by sending again. A change made in Google in the moment between the look and the removal would not be seen; the backup and the archive page remain.
8. The hidden records are never touched, so **Check my history** gives the same answer before and after. The way back is a backup, which has the tabs in it.
9. An older version of the app takes the missing tabs for damage and puts them back. They are harmless, are counted again and can be removed again. Every device should run this version first.

## Backups

Implemented 2026-12-27 and checked with synthetic providers only; not tried on real Google in the app. Retention and recovery targets as a whole (FD-009) stay open.

1. A backup is a whole Google copy of the portfolio spreadsheet, hidden records and work expenses included, named `FolioDash backup <date>` in a `Backups` folder inside the FolioDash folder. The archive and other files are not copied.
2. It can never be opened as the portfolio. Its name and its own tag (`foliodash` = `backup-v1`) go in the same request that makes the copy, and Google drops the original's tag from a copy.
3. A copy counts only after it was opened, its records passed their checks, and they begin with every row the spreadsheet held just before. It then gets a checked mark and a digest of its records. An unchecked copy is never offered, and goes to the trash after an hour, once a newer backup has passed.
4. One is made when the app reads the spreadsheet and a week, or a month if the person chose that, has passed since the last. When the records are the same as in the newest backup, nothing is copied. The choices are kept on the `Backups` folder, so every device follows them.
5. One is also made before a statement is replaced or deleted and before the previous history is restored, whatever the choice is. If it cannot be made, the change is held back and the person is told; the same change tried again looks for a backup again and then goes ahead either way.
6. The last 4, 8 (the default) or 12 regular backups are kept, and the last 5 made before a change. Older ones go to the Google Drive trash, only after a newer one passed. A spreadsheet that a restore put aside is never removed.
7. A portfolio that is not in its folder yet has no backups. **Organize your data** says beforehand that they begin. A new portfolio has them from its first statement.

Restoring replaces the whole spreadsheet, after the person agreed, and never mixes two histories:

1. The backup is copied, and the copy is compared with it and checked. Nothing else has changed until then.
2. The spreadsheet in use gets a pointer to the copy (`foliodash.replacedBy`) and is closed: its records tab is renamed, so no device, and no older app version, can save there.
3. The copy becomes the portfolio, and the closed spreadsheet moves to `Backups`, where a healthy one can be restored in turn.

A device that finds its spreadsheet closed or gone follows the pointer, or the note the restored file carries of the one it replaced (`foliodash.tookOver`), and finishes the third step if it was cut off. A pointer on a spreadsheet that was never closed is ignored, because that restore was given up. An unanswered expense save comes along, to be checked or given up. A restore does not begin while a save is unresolved on the device that starts it. The link to the spreadsheet changes, because a restored copy is another file.

## More than one portfolio spreadsheet

Built on `beta` on 2026-12-30 and checked with synthetic providers only; not tried on real Google.

A device keeps the spreadsheet it found first. When an account has two, for example because Google's search missed one that existed, or because one is in the trash and Google still opens it there, two devices can show different figures while every sync and check passes.

1. After a good read, and at most once an hour while there is nothing to settle, the app lists the portfolio spreadsheets of the account by their tag and asks whether the one in use is in the trash. **Sync now** looks again at once. It reads only.
2. The archive, the backups and a spreadsheet that a restore closed are not counted. Without a complete answer from Google nothing is said, and what was known stays.
3. **Your data** then shows what each one holds: how many statements, the last one, the days of work expenses, and the statements only it has. The Portfolio points there. Equal dates do not prove equal amounts, and the app does not claim it.
4. The person can use another one on this device, after a confirmation. It is read and checked first; when that fails, the device keeps what it has. The change waits while a save is unresolved. Nothing is written to either spreadsheet, nothing is merged and nothing is deleted: moving one to the trash is done in Google Drive.
5. The choice is for one device, and each device asks for itself. Another open window of the same browser keeps the spreadsheet it has until it is reloaded, and can put that one back as the device's copy.
6. A device with no saved copy still opens the newest one, and then says that there are others. A portfolio spreadsheet whose tag was never written is not seen by the others; **Organize your data** writes the tag again.

## The market prices file

Built on `beta` on 2026-12-29 and checked with synthetic providers only. A person turns it on under Market prices in Your data (`features/account/prices/`), or from the offer on the Portfolio (`app/portfolio/price-offer.tsx`). The value charts draw them (`docs/design/ui-system.md`, "Published prices on the value lines"); no figure reads them.

1. Published fund prices between the bank statements are kept in a spreadsheet of their own, `FolioDash market prices`, found by its tag (`foliodash` = `prices-v1`). It is made in the FolioDash folder when the app knows it, and otherwise simply in Google Drive. The portfolio spreadsheet is never written for it, and every bank statement stays the only record of its own day. The app's figures of now use the newest price, so they can be newer than this spreadsheet's own table, which shows the last statement.
2. It has three tabs, however many funds there are: `Prices` (a day in each row, a fund in each column), `Funds` (what was asked and found for each fund) and a hidden `Work` tab.
3. It exists only for a person who adds their own free key for the price service EODHD. The key stands in one cell of the hidden tab. It is never read back, shown, logged, copied to the device or put in an address the app itself opens. The service sees the key and the ISIN codes, never an amount.
4. Each connection asks for what is missing: a year for a fund that was never asked for, later the days since its last price and two weeks before them, for corrections. The app stops two below what the key allows in a day, which is 18 for a free key, so with more funds they take turns, the longest waiting first. Only when a day is too short does it look up what the key allows; that is not a counted request, and the formula takes out the one number, so the account's name and address never stand in a cell. Without an answer the key counts as free. A fund whose newest price had not arrived is asked for again the same day: from 8:00 universal time, at least three hours after the last look, and only with requests that every fund's first one leaves over (owner, 2026-12-30). A fund the service never had a price for is tried once a day and not again. The hidden tab keeps the day, the count and the hour of the last look.
5. Google fetches the answer through one formula on the hidden tab. The app reads the result, saves plain values and removes the formula. Each fund is saved before the next is asked for, so a run that is cut short loses nothing.
6. An answer with a wrong date, a repeated day or days out of order is refused whole. A price that is not above zero is skipped. The same prices again change nothing, a corrected one takes the place of the old one and is counted, and a saved day is never dropped.
7. A fund's prices are used only when they agree with the prices on its own statements, digit by digit, whether the bank rounds a price or leaves its last digits off. A statement from the first week of the known prices, or newer than them, is not held against a fund. One that differs, has no published prices or is in a currency without a rate is left out alone, with the reason.
8. A file whose content is not recognized is left as it is and reported. A deleted file means the prices are off; adding the key again collects them again. Taking the key away keeps the prices.
9. No failure here touches a save, a read or another screen. A wrong key and a service that is down give the same answer from Google, so the app names both.

## Automatic maintenance

1. A connection reads the spreadsheet's presentation-version marker with existing access. An absent or old version schedules one full organization after the normal quiet period, using fresh checked portfolio, source and expense records.
2. The version is marked current only in the successful layout batch. Current versions avoid rewriting every month on each refresh. Future presentation changes increment the version.
3. The check runs once per app session and is repeated on explicit reconnection.
4. Ordinary portfolio saves write the summary, together with the affected months in a workbook that keeps Bank tabs. Expense saves are confirmed first, then update their view and notify the shared session if projection maintenance failed.
5. Failed maintenance remains pending for a later connection or save, without opening OAuth from background work, retrying financial commands or initializing expenses.
6. Your data displays pending, organizing, current or needs-attention status. The manual action requests an immediate complete rebuild.
7. Maintenance and queued portfolio-view writes are serialized within an app session. Organization and the refresh after an expense save also take turns, because both write the Work expenses tab, and a waiting refresh is dropped when organization has already written every known entry. If a local portfolio or expense save completes during organization, a fresh rebuild is queued after activity settles. Known expense corrections missing from Google stop maintenance before submission.

Multi-device and manual-edit races are not a Google compare-and-swap guarantee: a racing structural change can refuse the batch, while financial records remain unchanged. A concurrent financial save may make a generated view temporarily older; financial records remain authoritative and the next view refresh rebuilds it. Old installed clients can still perform their old behaviour until updated. Use the app's existing **Reload to update** control before assessing a new version; do not erase the device copy.

The Google response reader also accepts an omitted default-valued sheet ID of zero, including its sheet-scoped metadata location, as documented by Google's sheet-operation samples.

## Summary migration (organization version 4)

Organization version 4 supplies summary compatibility renderings to ordinary saves, direct refresh and recovery, and full organization, so an unmarked `FolioDash` summary from an earlier report layout is not refused. Bank tabs have their own compatibility grids. A refusal at an unmarked summary is a migration gap, not evidence that financial records were damaged.

- The shared report builder reproduces both the known old layout and current reports as of earlier saved statement dates, using the same canonical metrics. Old layouts are generated lazily, only when an actual candidate needs checking.
- Complete value comparison is still required, including the known generated notice, headings, identifiers and financial values. A familiar title or disclaimer alone does not establish ownership. Unknown values, extra notes and formulas stop migration without submitting a layout batch.
- A recognized original is adopted in place and upgraded to the current report. Matching or singly owned generated numbered summary copies can then be consolidated through the existing atomic policy. The ledger and predecessor named ranges are not modified.
- No manual rename is needed for a recognized legacy summary. A connection with the older presentation marker schedules the version-4 upgrade automatically.

Regression fixtures freeze synthetic values from the old shipped report independently of the current renderer.

## Verification and limits

The provider fixture models ordering with Google's before-the-move index convention. Production requests use documented [sheet properties](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/sheets) and [developer metadata](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.developerMetadata). No private financial workbook was read or modified. Original-source retention (FD-004), backup and retention (FD-009), licensing (FD-011) and other existing acceptance gates remain open.

| Area                          | Checked (synthetic, 2026-11-09)                                                                                                                                                                                                                                                                                                                                                                                           | Not established                                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Organization and views        | Repeated runs without tab growth, exact legacy-view adoption, conflicting unmarked tabs, renamed or ambiguous ownership, lost responses, tab order and colours, expense inclusion, record-value preservation, refused atomic batches, integrity failure before submission                                                                                                                                                 | Actual Google formatting, merged or wrapped row heights, filter interaction, quota capacity, multi-device view races                   |
| Consolidation and maintenance | The response shape with an omitted sheet ID, original raw bank tabs plus generated copies, a lone numbered owned view, preserved formulas and changed values, atomic refusal, lost responses, automatic version upgrades, repeated connections without repeated rewrites, expense-view retries, source, ledger and concurrency-marker preservation, a local expense save paused against an in-flight full layout batch    | The state of any live workbook; simultaneous-device provider behaviour                                                                 |
| Summary migration             | An old empty report, a stale old report with newer ledger history, an unmarked current-format report from an earlier date, consolidation of an original plus marked `(2)` summary, repeat organization without growth, ledger and marker preservation, rejection of changed values, extra content or formulas                                                                                                             | Live Google and an original live summary were not read or verified                                                                     |
| Interface                     | Fresh-profile headless Chromium on the production interface with a synthetic local device copy and external requests blocked: the automatic-maintenance explanation and organizer control at 1280 pixels and at 320 pixels with 200% root text, with no horizontal overflow (screenshots stayed in ignored local acceptance output)                                                                                       | A connection to Google or sheet rendering; physical devices                                                                            |
| Repository gates              | `npm run verify` passed on macOS with Node 26.13.0 at each stage: 831 tests in 65 files (readable views and Organize), 841 tests in 65 files (Bank consolidation and automatic maintenance) and 848 tests in 65 files including all compiler targets, lint, repository policies, Pages composition tests, production build, PWA checks and Apps Script bundle verification (summary migration); `git diff --check` passed | CI on Node 22 and 24 and deployment are separate evidence; no browser or live Google formatting acceptance is asserted by these checks |

Existing synthetic tests cover parts of the old statement format, including replay, tampering, lost acknowledgements, restore and conflicting tabs. Existing financial, source-retention and expense correction tests continue to apply.

## Proposed normalized statement safety gates

Assessment only. No normalized source writer is implemented or enabled. The existing checked source remains authoritative; this section does not authorize rewriting history or changing a live workbook.

The Fideuram reader currently uses category and contract subtotals to reconcile the fund positions. Its result exposes fund identifiers, names, market values, exact quantities, prices and exchange rates, category subtotals and the grand total. The retained original sheet also contains information the result does not expose, including contract and holder identifiers, subscription dates, average carrying prices, acquisition exchange rates, risk figures and details of categories that are not tracked. Risk can be unreadable without rejecting an otherwise valid statement. A new format must account for each of these separately, distinguish absent, unreadable and ambiguous values, and retain sufficient provenance to explain conversions. It must not infer that an untracked category has no underlying details.

Cash decisions are independent records, not facts found in the bank export. The confirmed statement date, source identity, decisions, reconciliation outcomes and any meaningful conversion adjustments must remain associated with the source. Decimal quantities, prices and rates require exact representations; money and calculations continue to use the canonical financial rules. Notes are omitted only at a confidently identified boundary; an unexpected layout must not silently discard content.

Before a new writer is enabled, evidence must cover:

1. A field-by-field mapping from synthetic source variants to a versioned normalized record, including non-fund categories, missing values, ambiguous readings, exact decimal precision and notes boundaries. Unsupported layouts and unsupported versions must fail closed.
2. Checked decoding and unchanged checksum/reference validation for existing sources, mixed old/new histories, and an older client encountering a new record. Existing source rows must not be rewritten. A new format must not masquerade as an older schema.
3. Exact comparison of replayed snapshots and frontend inputs for old and normalized synthetic sources, including attachments, older statements, revision restore, manual entries without sources, and dense dates. Compare independently worked expected figures as well as equivalent implementations.
4. The current write protocol's failure cases with the new source: interrupted and corrupted records, stale reviews, concurrent proposals, duplicate commands, lost responses and read-back, quota failures, and explicit recovery. Unknown write outcomes must not trigger blind retries.
5. Generated spreadsheet views that retain meaningful fields, preserve personal or unrecognized tabs and formulas, and recognize verified legacy views without treating a title as ownership. Confirm a failed or uncertain view rebuild cannot change financial records.
6. Synthetic end-to-end import, save, reload, history check and recovery with a stand-in provider and then a separately identified synthetic Google workbook. The latter is not implied by local tests and requires an authorized Google session. Document actual results and remaining device and concurrency limits.
7. A separately verified backup and restore path before use on real history. A device copy alone does not contain all original statement evidence, and Google version history alone is not a tested portable backup.

Existing synthetic tests are baseline evidence only, not proof of any future normalized format. Live Google race and scale evidence is described in the Google backend contract; it likewise does not verify a new source format.
