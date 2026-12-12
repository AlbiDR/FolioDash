# Synthetic onboarding acceptance

How to prove FolioDash's first-use journeys with synthetic data only: an isolated acceptance build that cannot touch a normal workbook, generated fixtures, the financial and recovery checks to run, and the evidence recorded so far. It covers the Excel history route ([importing history](importing-history.md)), the manual first statement and account switching, and the Google behaviour in [Google setup](google-setup.md).

Status: **Local acceptance build and generated fixtures implemented. The synthetic Google create/save/read-back/replay flow passed from an Android emulator on 2026-11-04. The fresh-account manual journey from the deployed origin, a physical Android phone and WebAPK packaging are separate gates and remain pending.**

## Isolation before Google access

The ordinary app searches the Google account for its existing FolioDash workbook. An incognito window or fresh device alone does not isolate a synthetic test from that workbook.

Use the dedicated local acceptance build when a separate test account is unavailable. It shares the production parser, financial kernel, session and Google API paths, with explicit differences at the composition boundary:

- Google discovery and creation use title `FolioDash SYNTHETIC ACCEPTANCE` and app-property key `foliodash-synthetic-acceptance` instead of the ordinary workbook identity. The fallback name search is also isolated. Restoration preserves this identity.
- The ledger cache uses `foliodash.synthetic-acceptance.ledger.v1`, so it does not load, replace or clear the normal portfolio cache.
- A visible synthetic-acceptance banner identifies the build. The normal build disables this mode at compile time; `verify:pwa` rejects synthetic identity/cache markers in production JavaScript.
- The existing public OAuth client ID and `drive.file` permission are reused. There is no new OAuth client, secret, scope, deployment or public test-data endpoint. Workbook selection is an application safeguard, not a new OAuth security boundary: the existing client retains the Google permissions previously granted to it.

Tests cover distinct workbook discovery, creation, name fallback, session connection and cache clearing/corruption with an ordinary workbook/cache already present. They use synthetic data and a stand-in for Google. They do not establish live provider behavior.

## Prepare the local run

```sh
npm run build:fixtures
npm run build:acceptance
npm run preview:acceptance
```

The preview is local at `http://localhost:1234/`. Supply the existing public Google client ID through `VITE_GOOGLE_CLIENT_ID` when building, or through the existing Advanced setup in Your data. The origin must already be authorized for that client. Do not create keys, change consent/scopes or publish the app to make a check pass.

Fixtures are generated under ignored `dist/acceptance/onboarding/`, outside the production `dist/web/` artifact. They contain synthetic holdings and identifiers from the existing synthetic test fixtures. No real financial file is read. XLSX entries use DEFLATE compression so the device exercises the real decompression path.

| Selection                                   | Purpose                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `individual/` (three XLSX files)            | Actual Android multiple-file selection and three-month import                        |
| `combined/synthetic-history.xlsx`           | One workbook with three dated statements deliberately out of order and a Notes sheet |
| `validation/synthetic-missing-date.xlsx`    | February needs an explicit date; the November container date must not be used        |
| `validation/synthetic-duplicate-month.xlsx` | Two January dates must block review until one is excluded                            |
| `validation/synthetic-invalid-formula.xlsx` | A formula-bearing statement must be refused                                          |
| `expected-results.json`                     | Synthetic inputs and independent expected totals                                     |

For a connected Android emulator, reverse local port 1234 and transfer only this generated directory into a clearly named Downloads folder. Files copied with ADB need indexing by Android's Downloads/media provider before the native picker lists them. Index only these generated files; absence from Recent is not proof that the app rejected a workbook.

## Financial and recovery acceptance

Use either the three individual files or the combined workbook for the first save; they represent the same history. Enter opening net invested of **1.000,00** for each of the two funds, then explicitly answer **No** to cash movements in February and March.

| Statement  |  Funds value | Net invested |         Gain |
| ---------- | -----------: | -----------: | -----------: |
| 2026-01-31 | 2.850,00 EUR | 2.000,00 EUR |   850,00 EUR |
| 2026-02-28 | 2.900,00 EUR | 2.000,00 EUR |   900,00 EUR |
| 2026-03-31 | 3.000,00 EUR | 2.000,00 EUR | 1.000,00 EUR |

Before saving, verify chronological order, dates, selected sheets and retained answers when moving backward. Confirm that Google connection does not navigate away from the review. If Google requests credentials or fresh permissions, the maintainer completes or explicitly approves that step; never collect credentials in the chat or logs.

After explicit confirmation, require all three saves to be acknowledged and read back. Reload and synchronize; the three months, figures and stored sources must remain intact. Run Check my history in Your data. Re-select the equivalent input format and verify that recorded months cannot be duplicated. Check an offline reload, reconnect and a read from another supported device before claiming cross-device support. A forced network interruption must be reconciled through Check what happened before resuming; never retry an uncertain financial write merely to finish a test.

Do not delete or alter an existing workbook, revoke access, change sharing, or clear a real device copy during cleanup. Test-workbook deletion is a separate explicit action. Keep account emails, workbook IDs, tokens, real screenshots and private exports out of repository evidence.

## Fresh account with a manual first statement

The priority journey is a person discovering the published site with no FolioDash workbook and no device copy, connecting Google, and entering their first statement manually. Excel history is optional. A first-month baseline must not require previous monthly statements, an existing workbook, Apps Script setup or manually created ledger tabs.

An automated regression covers it with synthetic inputs: `src/interfaces/web/app/session/session-suites/starting-and-device-copy.test.ts` takes the actual manual statement preparer through first connection, workbook creation, direct commit and a fresh-device read. Two funds are valued at 1.300,00 and 900,00 EUR on 2026-11-15, with explicitly supplied opening net invested of 1.000,00 EUR each. It asserts one workbook, one saved statement, 2.200,00 EUR total value, preserved opening balances, a hidden ledger, a visible readable view and identical remote history on a second device with an empty cache, and a second connection must reuse the workbook. It uses FakeGoogle, so it does not prove deployed Google consent, API behaviour, real-account isolation or rendered manual-entry usability.

Live acceptance for the exact scenario:

1. Use a separate Google test account that has never connected to FolioDash, in a fresh browser profile. Open the public site, choose Continue with Google and complete Google's own consent screen. No credentials are entered into FolioDash. Record whether access is permitted without developer or test-user setup.
2. Confirm the app opens Update your portfolio with an empty personal history. Choose Enter manually. Use valuation date 2026-11-15 and synthetic funds and values only; no real account or financial records belong in public evidence.
3. Continue to movements and review. For the first statement, supply net invested **as of that valuation date**, separately from market value. This is a starting balance, not a new contribution made on that date. Do not guess it from the valuation. Missing opening amounts must prevent confirmation.
4. Confirm once. Require an acknowledged save, a matching portfolio baseline and exactly one new FolioDash workbook in that test account, containing its hidden technical ledger and readable portfolio view. A manually entered statement has no attached bank-source document; that limitation must not imply the financial record failed to save.
5. Reload, sync and check the date, both funds, 2.200,00 EUR value and 2.000,00 EUR net invested. Open a second fresh profile and reconnect the same test account; require the same workbook and values with no new workbook or duplicate statement.
6. With only a first valuation, period-to-period performance has no previous observation. An unavailable monthly return is expected; fabricated historical points or a false return are failures. Add a later statement only as a separately reviewed test.
7. Review denial, closed sign-in and lost-acknowledgement handling without blindly repeating an uncertain financial save. Preserve the entered review and use the original-command outcome check.

The earlier Android-emulator Excel proof is evidence only for its named local-origin, account and Excel route. Fresh-account consent and this exact manual journey from the deployed origin remain pending. Maintainer-observed steps must be distinguished from direct automated browser evidence. Do not record account details, tokens or workbook IDs in this document.

## Account-switch and manual-entry rules

These rules came out of live findings on the fresh account.

### Account-switch defect found during the fresh-account check

Use a different Google account once opened the chooser but then refreshed the former workbook, retaining the former device copy on failure, so the original statements were still displayed after sign-in. The behaviour now required:

1. The explicit switch clears the prior portfolio and expense copies, remembered access and account hint, invalidates older reads and sign-ins, cancels queued derived views and announces the reset to other windows before opening the chooser.
2. It then discovers or creates the selected account's workbook. Cancelling the chooser leaves the old data hidden.
3. It clears device state without deleting either workbook or revoking the old account's Google grant. Ordinary Reconnect with Google keeps the existing workbook and copy on cancellation.
4. An explicit chooser cannot reuse an already-running quiet sign-in token. If that request is still active the chooser fails without accepting its result, and the person can retry when it finishes.
5. A financial operation suspended before submission checks the account generation again and submits nothing if the account changed. Already-submitted writes keep their unknown-outcome handling.

Synthetic regressions cover two separately routed Google accounts, an old workbook shared with the new account, no requests to the old workbook under the new token, cleared portfolio and expense caches before sign-in, cancellation, delayed old-account refresh, prevention of a suspended old-account save and refusal to reuse a quiet sign-in for the chooser. They replace an earlier test that used the same account, token and workbook throughout and so missed the defect. The fix must still be confirmed live on the deployed origin as part of the fresh-account journey.

### Removing a fund from a manual entry

A newly added fund row uses a secondary **Remove fund** action. It removes only that draft row, with a notice that nothing has been saved and an Undo removal action. A previously recorded holding instead uses **Mark as no longer held**, with a linked explanation that a full sale and proceeds review follows before saving, and a notice that preserves saved history. Accessible action names identify the fund. No sale or history change is inferred by removing a row, and the existing draft-only removal and explicit financial review are unchanged. The actions inherit the shared hover, focus and press feedback, and row arrival, the removal notice and undo use the existing motion system and reduced-motion handling. The rendered known-holding branch, screen-reader behaviour and physical-device feedback remain OPEN until separately observed.

### Check my history wording and pipeline

A source-free valid ledger says Saved records are valid and explains the replay limit, without a misleading zero-of-one replay headline. The message lists the possible reasons a source is absent (old entry, restoration or manual entry), because existing records do not encode why. Mixed histories keep their replay coverage, and genuine source mismatches and unreadable documents remain failures. Simultaneous checks join one in-flight read and replay, results are discarded if the account or workbook changed, and a later explicit check fetches again. Failures clear the in-flight operation. There is no result cache, write retry, extra scope or storage migration, and the pure financial and replay rules are unchanged.

## Evidence ledger

All evidence is synthetic. Account details, workbook IDs, tokens and raw request or response bodies are not retained in the repository.

### Android emulator run, 2026-11-04

Environment: Android Emulator running Android 16 / API 36, Chrome 133.0.6943.137, the production-compiled local acceptance build through ADB port reversal. This is a real Android runtime in an emulator, not a physical device. Only sanitised operation and status metadata were kept: discovery used the synthetic identity, creation used the synthetic title, one workbook was addressed, three append calls succeeded and no HTTP failures were observed. The ordinary portfolio cache was absent throughout. This is one-account, local-origin evidence, not a two-account isolation or simultaneous-write guarantee.

| Check                                                                             | Result                                                                                                                                                           |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixture generation and deterministic interpretation and financial expectations    | PASS in automated tests                                                                                                                                          |
| Acceptance identity and cache isolation with an ordinary workbook already present | PASS against the in-memory Google stand-in                                                                                                                       |
| Combined workbook selected through Android's native Documents picker              | PASS: three dates proposed, Notes explicitly excluded, no preflight errors or page overflow                                                                      |
| Multiple-file selection through the native picker                                 | PASS: three compressed XLSX exports selected together, independently dated and parsed without errors or overflow                                                 |
| Opening amounts and cash review on Android                                        | PASS: Android keyboard accepted Italian amounts; opening values and explicit No-movement answers reached final confirmation with zero saves and no page overflow |
| Google sign-in from the emulator                                                  | PASS after maintainer sign-in; subsequent account selection reused existing consent                                                                              |
| Synthetic workbook discovery or creation, save and read-back                      | PASS: discovery and creation returned HTTP 200; three ledger append calls returned HTTP 200; three months read back with expected values and invested amounts    |
| Reload, Google synchronisation and source-replay health check                     | PASS: three months retained after reload, explicit sync reported healthy, and 3 of 3 months rebuilt exactly from saved sources                                   |
| Equivalent combined workbook after saving individual exports                      | PASS: recorded months blocked review; exactly three successful ledger append calls in the run                                                                    |
| Offline reload                                                                    | PASS: Android Chrome reported offline, loaded the cached app and retained all three synthetic months; network access was restored afterwards                     |
| Physical phone, installed WebAPK and live HTTPS-origin behaviour                  | NOT RUN                                                                                                                                                          |

The localhost run does not prove that Chrome's WebAPK service can package or update an app from the intended deployment origin. No cloud publication is authorised or performed by this procedure.

The first save in that run failed before committing: the import preparer returned parser fund objects carrying extra exact-decimal fields with BigInt values, which the strict canonical JSON writer correctly refused. Read-only command-outcome checks confirmed the statement was not recorded, and the write was not blindly retried. The preparer now maps each fund explicitly to its public review fields (`isin`, `name`, `marketValue`), exact source cells are retained separately, and canonical JSON validation and financial calculations are unchanged. A regression test takes generated compressed Excel files through the real direct-commit, checksum and source-storage path and validates all three read-back sources against the Google stand-in.

### Deployed fresh-account checks, 2026-11-15

| Check                                                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh account after the account-switch correction was deployed                         | Maintainer-observed: Statements saved: 0, Last checked against Google: just now, Healthy: every record passed its checks. Live evidence of the corrected connection and empty-history state. The first manual save and reload were still pending at that point.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Direct read-only inspection of the deployed app and linked workbook (built-in Browser) | One saved statement dated 2026-11-01 (the date actually entered, not the example above), the two expected synthetic funds, 2.200,00 EUR fund value, 2.000,00 EUR net invested and 200,00 EUR gain. The visible FolioDash view and hidden `_FolioDash` ledger were present, and Google reported the workbook saved and private. A temporary XLSX export kept outside the repository passed the canonical ledger parser and checksums with one META, SNAPSHOT, TIMELINE and COMMIT record, zero trailing rows and no source records. An app update and reload followed by a fresh Google check kept the same figures and a healthy ledger status. No financial records or sharing settings were edited. |

### Local verification of later refinements

| Date       | Change                                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-15 | Account-switch correction                                               | `npm run verify` passed 903 tests in 72 files with all TypeScript targets, strict lint and policy checks. The production-renderer audit passed 43 journey assertions and 553 control samples; it does not exercise real signed-in account switching. Dependency audit: zero vulnerabilities.                                                                                                                                                                                                                    |
| 2026-11-15 | Fund removal wording                                                    | `npm run verify` passed 903 tests in 72 files. The source control inventory was regenerated and reviewed. The production Chrome interaction audit passed 46 journey assertions and 553 control samples across 18 states, including the draft-removal and undo checks. Synthetic renderer checks, not a completed live first-save journey.                                                                                                                                                                       |
| 2026-11-15 | History explanation, history-check pipeline and money-review refinement | `npm run verify` passed 907 tests in 72 files plus all static and build gates. actionlint 1.7.12 passed across all six workflows. The regenerated source inventory classifies 166 control templates. The production Chrome audit passed 56 journey assertions and 596 control samples across 20 states. Dependency audit: zero vulnerabilities. Provider reads, source integrity checks, canonical replay and explicit save and reconciliation rules stayed enabled, and no live financial record was modified. |

## Remaining acceptance gates

- Fresh-account consent and the manual first-statement journey from the deployed origin (see the procedure above).
- Physical Android, the installed WebAPK, and live HTTPS-origin behaviour.
- Two-account isolation and simultaneous-device writes ([Google setup](google-setup.md)).
- The rendered known-holding removal branch, screen readers and physical-device feedback (OPEN).
