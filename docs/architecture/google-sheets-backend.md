# GitHub frontend and Google Sheets records

Decision IDs: **FD-013** (selected architectural direction), **FD-014** (proposed runtime connection)  
Status: **The Apps Script service was removed from the repository on 2026-11-19 by owner decision. The direct browser route (FD-017) is the current direction; its live proof is still open. Sections 1, 2, 3, 3.1, 3.2 and 7 describe the removed service and are kept as its design record.**  
Created: 2026-11-01  
Parent authority: [CleanStack Architecture](cleanstack.md)

Current direction: FD-017 in the owner's private decision register: direct browser-to-Google access under `drive.file`, with no script per person. The Apps Script service was removed on 2026-11-19, before the live proof of the direct route was recorded.

## 1. Decision and scope

FolioDash uses GitHub for reviewed source and intended static frontend delivery, the user's private Google spreadsheet for financial records, and Google Apps Script for the application service. The dashboards, charts, review screens and navigation belong to FolioDash, not spreadsheet cells.

No independent database/server provider is required by this direction. Google Sheets and Apps Script **are the backend**; this is not a backend-free application. A standard Google Cloud configuration may still be required for OAuth/API access. No cloud resources or deployments are authorised merely by this document.

The user's direction replaces the previous assumption of an unspecified separate cloud database. Framework, exact OAuth scopes, connection/deployment ownership, source retention, support limits and operational proofs remain explicit decisions/gates.

## 2. Essential correction: GitHub secrets are not a runtime bridge

GitHub Actions secrets are available to authorised workflow jobs, not privately callable by a user's browser. Building a secret into JavaScript, HTML, JSON, a URL or a downloadable artifact exposes it to the visitor. A static site cannot keep a service-account key or universal Apps Script password confidential. GitHub Pages serves static assets; it is not an authenticated server-side proxy. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)

The intended separation is:

| Item                                             | Owner/location                            | Browser visibility                                     |
| ------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------ |
| Source, tests, static UI                         | GitHub repository/build                   | Delivered frontend code is inspectable                 |
| Public OAuth client ID and deployment identifier | Reviewed public configuration             | Expected; these are not access credentials             |
| User Google access token                         | Short-lived authenticated browser session | Required by the authorised client; not a shared secret |
| Optional deployment credential                   | Restricted CI secret store                | Never emitted into frontend artifacts                  |
| Imports, ledger and cash records                 | User-owned private Google workbook        | Returned only through authenticated authorised access  |

Actions may test/build/deploy code. They must not fetch bank data to build a dashboard, publish private exports, hold every user's Google refresh token, or serve as a per-interaction financial request queue. Workflow redaction is not a guarantee against credential leakage. [GitHub Actions security](https://docs.github.com/en/actions/reference/security/secure-use)

## 3. Logical data path

```text
GitHub source -> reviewed build -> static FolioDash PWA
                                      | user grants Google access
                                      v
                               Google authorisation
                                      |
                                      v
                        Authenticated Apps Script service
                                      |
                                      v
                      User's private Google spreadsheet
                        bank imports + committed ledger

Private financial responses return to the user's device, not to GitHub.
```

The Google identity/deployment mechanism must establish the caller independently of request fields. Every handler validates input and access to the connected workbook. A sheet ID or deployment URL is a locator, not authorisation.

### 3.1 Proposed connection to prove first

The leading candidate is a browser Google OAuth client calling an **Apps Script API executable** through the authenticated `scripts.run` API. Reads and commands both use this narrow service so the browser does not directly edit ledger ranges.

Google documents requirements for this route: an API-executable deployment, an appropriately scoped user OAuth token, a common **standard** Google Cloud project for script and OAuth client, and the Apps Script API enabled. The execution API does not support service accounts. These requirements mean connecting an arbitrary copied/bound script is not automatically sufficient. [Google execution guide](https://developers.google.com/apps-script/api/how-tos/execute)

Do not assume browser-to-Apps-Script access works merely because an authenticated command-line call succeeds. Browser-origin handling, token consent/expiry, consumer versus Workspace accounts and actual execution permissions are mandatory proof gates.

Two deployment ownership options remain open under FD-014:

- **One centrally maintained API executable:** preferred candidate for simple user onboarding. It must operate with each caller's authorised access and verified workbook binding, never a developer-owned universal financial identity. Code-delivery/operator trust remains material.
- **User-managed script deployment:** greater ownership separation but additional setup and updates; a common OAuth project requirement may make third-party onboarding impractical. Do not promise a one-click install without proving it.

Choose one before implementing connection/setup screens. Do not create both service models speculatively.

### 3.2 Routes not silently substituted

- A publicly readable `pubhtml`/CSV/JSON export is not an acceptable private financial API.
- An anonymous execute-as-owner web app protected by a password embedded in the PWA is forbidden. Google distinguishes execute-as-developer from execute-as-accessing-user, with different authority. Never forward the script owner's OAuth token to the browser. [Apps Script web apps](https://developers.google.com/apps-script/guides/web)
- A normal `fetch()` to a protected `/exec` URL is not assumed to solve Google login, redirects or CORS. Content Service uses redirects; JSONP is inappropriate for sensitive data. No `no-cors`, JSONP, disabled browser security or public-sheet workaround may satisfy the gate. [Content Service](https://developers.google.com/apps-script/guides/content)
- `google.script.run` is not a generic API available to arbitrary GitHub-hosted pages. Serving the frontend through Apps Script HTML Service changes the hosting/sandbox/PWA architecture and requires a separate decision. [HTML Service restrictions](https://developers.google.com/apps-script/guides/html/restrictions)
- Direct Sheets API access with user OAuth is a possible read-only alternative, not an approved client-side financial-write path. It would need its own coherent-read and scope design.

If the selected route fails its live proof, report the exact limitation and revisit FD-014. Do not introduce an unapproved proxy provider or weaken the privacy boundary to make it work.

## 4. Workbook storage and readable views

The owner requires the workbook to be readable and consistently organized as well as serving as storage. The [spreadsheet organization contract](../operations/spreadsheet-organization.md) defines the implemented reports, tab order, formatting and safe maintenance. This presentation amendment does not change financial authority: **imports alone cannot recover contributions, withdrawals, opening net invested or corrections**. Those facts are not contained in valuation numbers.

A second spreadsheet, the statement archive, holds a readable copy of each bank statement and has no authority: nothing reads it ([the statement archive](../operations/spreadsheet-organization.md#the-statement-archive)). Whole copies of the portfolio spreadsheet are kept as [backups](../operations/spreadsheet-organization.md#backups); one has authority only after a restore the person agreed to. Published fund prices between the statements are kept in a third spreadsheet, [the market prices file](../operations/spreadsheet-organization.md#the-market-prices-file), which has no authority over any figure.

Proposed minimum roles, not final tab names or a migration to run now:

| Role               | Contents                                                                                            | Authority                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Bank import tabs   | Approved imported source representation, statement date and provenance                              | Evidence; not automatically confirmed financial history       |
| Technical ledger   | Committed valuations, opening balances, cash movements, lifecycle, corrections and command receipts | Financial source of truth                                     |
| Technical metadata | Schema/policy version, workbook identity and revision/index information                             | Supporting state; never enough to reconstruct missing history |

No dashboard/chart/helper-table tabs are required for the new interface. Hidden/protected technical tabs reduce accidents; they are not a security barrier against workbook owners/editors. Missing or corrupt ledger data stops financial writes; the service must not silently reinitialise it from current bank values.

Existing legacy `_Portfolio Ledger` records may be migration input. New technical names and schema are versioned and mapped deliberately; do not rename, delete or adopt live tabs as part of documentation work.

All data stays private in the user's Google account unless the user deliberately shares it. FolioDash must not publish the sheet, require sharing it with the developer, or copy portfolio records into a developer-owned central workbook.

## 5. Imports and confirmation

The desired complete workflow remains in the PWA:

1. Select a bank XLSX locally; parse and validate it without sending it to GitHub.
2. Review the candidate date, identities, subtotal, fund changes and opening/cash inputs.
3. Confirm against a known committed workbook revision.
4. Apps Script revalidates semantics and authorisation, records approved evidence and commits history through the protocol in section 7.
5. Refresh projections from the acknowledged committed revision; other devices read the same workbook.

Full original XLSX upload to Drive is not implicit. The exact evidence representation and unnecessary bank/account fields retained in native import tabs remain FD-004 decisions. A converted Google sheet is not a byte-identical backup of an XLSX file; file-byte and semantic fingerprints have separate versioned meanings.

A compatibility path may select a bank tab that the user manually imported into the workbook. It still needs preview, cash inputs and explicit commit. Merely adding/editing a bank tab must never silently change the confirmed performance history.

Reconstructed early history remains labelled reconstructed. The existing workbook and snapshots are not discarded, and historical inputs are not re-entered manually by default.

## 6. Financial logic and service contract

The pure kernel and reporting policies remain those in the parent ADR. Shared source is built for the browser and Apps Script runtime as appropriate, rather than maintaining one formula set in web components and another in `.gs` files. Apps Script runtime compatibility must be tested; framework/Node APIs do not belong in the kernel.

Browser calculations support responsive previews and views; the trusted Apps Script command path independently validates the same canonical rules before publishing a commit. Google-managed readable records do **not** provide FolioDash E2EE.

The proposed service exposes operations by purpose, not arbitrary spreadsheet ranges:

| Operation                | Required outcome                                                         |
| ------------------------ | ------------------------------------------------------------------------ |
| Connect/check workbook   | Authorised caller-bound identity, schema, compatibility and capabilities |
| Read portfolio           | Coherent committed revision, policy and bounded records                  |
| Inspect candidate import | Typed validation findings and expected-revision review context           |
| Commit import            | Idempotent acknowledgement or typed conflict/failure                     |
| Read command outcome     | Resolve a timeout without blindly importing again                        |
| Correct/restore          | Explicitly reviewed, versioned and recoverable change                    |
| Export backup            | Complete authorised ledger and declared evidence coverage                |

Every remotely callable handler checks its boundary independently. Accepting an arbitrary function name, caller-supplied account identifier, cell range or sheet ID must not bypass the workbook binding. Audit the actual callable surface of the chosen deployment, including generated helpers.

Server state must be caller-scoped, not a single globally selected spreadsheet. Apps Script distinguishes user-scoped properties from properties shared by a script; the binding/key strategy must prove its identity semantics in the selected deployment. Do not use a shared property to hold the last user's workbook. [Properties Service](https://developers.google.com/apps-script/guides/properties)

## 7. Commit publication and concurrent access

Google Sheets is not a relational database with multi-request transactions. This design preserves **atomic publication of a coherent financial revision**, not a claim that every preceding cell write rolls back on error.

Proposed protocol, to verify under fault injection:

1. Authenticate/authorise; acquire the appropriate service-side lock with a bounded wait.
2. Read and validate the latest committed revision; check expected revision and account-scoped idempotency receipt.
3. Validate the candidate, reviewed evidence and all affected financial/lifecycle invariants.
4. Write a staged immutable revision payload and its checksums; read/verify the necessary written content before publication.
5. Publish one complete commit record using a defined write primitive. Readers accept only a valid committed revision with a complete, matching payload; staged/uncommitted rows are not financial history.
6. Return the durable command/revision receipt. If acknowledgement is lost, reconcile that command ID before retrying.

The final publication primitive, coherent-read checks and timeout behaviour are proof obligations, not assumed database guarantees. A reader must not silently display an older revision if a newer committed marker is damaged. A malformed staged tail may be ignored as uncommitted only under the explicitly tested format rules.

Locking coordinates participating script executions, not manual spreadsheet edits or unrelated scripts. Check evidence and committed-state integrity around mutation; unsupported external edits stop writes and lead to a recoverable diagnosis. Document lock scope: Apps Script document locks may not exist in a standalone/web execution; a script-wide lock can serialize users and become a bottleneck. Never assume a per-workbook distributed lock from a client-side mutex. [LockService](https://developers.google.com/apps-script/reference/lock/lock-service)

Keep data writes batched and formatting out of the service's hot path. No repeated chart rebuilding, sheet resizing, source-file rewriting or UI generation occurs on import. Exact parser and commit limits are measured, named and enforced.

### 7.1 Implemented against an in-memory sheet

The protocol's logic exists in `src/applications/ledger/ledger-service.ts` (use cases: read the ledger, commit a statement, read a command outcome) and `src/adapters/ledger/row-ledger-store.ts` (the row format), behind a minimal `RowSheet` port. It is exercised with an in-memory sheet that can be made to fail, so the failure paths run in CI. This is **not** a test of Google Sheets or Apps Script.

Row format version 1, append-only, every field plain text so a sheet cannot retype it:

- Each row is `revision`, `type`, `payload`, `checksum`. A revision is one `META` record (schema version and funds), a `SNAPSHOT` record for each snapshot that is new or changed, `TIMELINE` records listing every snapshot of the revision by row index and checksum, and finally one `COMMIT` record.
- A payload's checksum is the SHA-256 of its text. The commit record's checksum covers all of the revision's other records, and it carries the record count, the command id and a checksum of the command's content.
- A reader trusts only the last revision whose commit record matches. Rows after it are an interrupted write: they are ignored and reported, never read as history. Any checksum, structure or reference failure, and any ledger that breaks its own rules, is reported as damaged and blocks further writes. The service never rebuilds a damaged ledger from current data.
- A command id is recorded with its revision. Repeating a command returns the earlier result without writing; reusing the id with different content is rejected. A review against a revision that is no longer current is reported as stale.
- A failed write is classified: known not committed (safe to retry with the same id), committed after all (a lost acknowledgement, resolved by reading), or unknown (the store could not be read afterwards; read the command outcome first).
- A screen asks one rule whether a save must be checked before it is sent again: `isUncertainSave` in `src/applications/session/uncertain-save.ts`. It covers the answers to statement saves and their checks, expenses, checkpoints and the restore from a device. A save that may have landed and a save that landed but could not be read back both need the check, and each keeps its own status so the screen can say which it is. A status added to any of these answers does not compile until it is judged there.
- A screen that holds an uncertain statement or history save asks about it through one hook, `useSaveCheck` in `src/interfaces/web/presentation/use-save-check.ts`. It runs one check at a time, reads only, and is given no way to write. Each save keeps its command id together with the spreadsheet it was sent to, and the check looks only there, because the same command is never found in another spreadsheet and would read as not saved. A check that throws, a save with no spreadsheet to look in, and an answer that would release the screen after another spreadsheet was connected all leave the save uncertain. An answer for a save the screen no longer holds is ignored. Work expenses and checkpoints check through their own sessions.
- What the screen then shows comes from one component, `SaveOutcome` in `src/interfaces/web/presentation/save-outcome.tsx`, for the statement review, the Excel import and the history file. It reads the answer through `isUncertainSave`, so an uncertain save is offered its check and can never be offered a second send, and with no spreadsheet connected its words stay without a button.

What a person reads about a save has one home, `src/interfaces/web/presentation/save-text.ts`. It holds one sentence per result status for each kind of save, and a status without a sentence does not compile. Its `unresolved` group is written in `src/interfaces/web/presentation/unresolved-save-text.ts`, because Portfolio, the first screen, needs it while the rest loads with the screens that save. A result that is unknown, or saved but not read back, never reads as "nothing was saved", and a message that comes with a failure is passed on as it came. One exception is left from before: the two screens that restore the previous history show their own sentence for a result that is unknown or not read back, the same for both. Messages made by the session and the Google adapters stay where they are made.

The Apps Script side was removed from the repository on 2026-11-19: its server entry, its row-sheet adapter and its bundle check are gone. The protocol's logic remains in `src/applications/ledger/ledger-service.ts`, which the browser uses.

Proved by tests against the in-memory sheet: interruption before the commit record, a failure before any write, a lost acknowledgement after the commit record, an unreadable store after a failure, a repeated and a conflicting command, a stale review, a rejected statement, and tampering with a snapshot, the header, the commit record and a timeline reference. Gate G5 remains NOT RUN against real Sheets and Apps Script: concurrent executions, the lock's real scope, quotas and the actual publication primitive are still to be proven.

### 7.2 FD-021 direct-writer amendment (2026-11-05)

FD-021 introduced a named-range predecessor claim plus typed ledger append. The live result in section 7.3 supersedes the original uniqueness assumption. FD-021 also permits a bounded access session and foreground/reconnect polling. FD-022 (2026-11-07) moved that session from tab-only storage to the device, with quiet renewal on the next click. The [operational contract and evidence](../operations/google-setup.md#sign-in-and-access-rules) owns the session details and limits.

### 7.3 Ordered dated proposals

On 2026-11-29, two synchronized browser clients submitted batches with the same predecessor claim to real Google Sheets. The workbook kept both named-range records with the same ID and both dated revisions. The reader detected the fork and retained the last checked device copy. A named-range ID alone cannot enforce WRI-2 for these concurrent requests.

The gated dated writer uses ordered proposals from the first save, including the first write into a legacy workbook or an empty workbook. It appends each complete schema 4 proposal in one Sheets request. Its header binds the predecessor's revision ID and checksum, its records use references relative to the proposal, and a checked seal covers the complete payload. The first complete proposal in Sheets append order whose predecessor is the current accepted revision becomes the accepted revision. A later proposal for a known predecessor is stale. Its rows remain in the user's workbook as evidence. Only the accepted proposal contributes its source and command receipt to the effective ledger. A corrupt proposal, unknown parent or format downgrade fails validation. Acknowledgement and lost-response handling both use the elected receipt under WRI-1, WRI-3 and WRI-4.

The 2026-11-29 live rerun held two different synthetic dated proposals from the same checked predecessor and released them together. Real Google Sheets returned HTTP 200 for both requests. FolioDash read back one effective receipt, showed the other reviewer a stale result and retained a healthy ledger on both browser profiles. The next dated save succeeded and replay matched all five effective bank sources. A separate empty-workbook race also returned HTTP 200 for both proposals and elected one opening receipt. These runs used one authorized account and two isolated Chrome profiles on one Mac.

A 2026-11-29 scale run on real Google Sheets appended 181 daily synthetic statements (1 April to 28 September 2026) through the production import screen to a synthetic acceptance workbook that already held three monthly statements. The dated writer was enabled only in an uncommitted local acceptance build. Google's per-minute Sheets quota answered HTTP 429 about every ten saves, which held the import to roughly five to seven statements a minute. Each 429 left one save with an unknown outcome. The import paused, the outcome check confirmed the save once the quota cleared, and the remaining statements resumed without a blind retry. Afterwards the sheet reported every record healthy and Check my history replayed 184 of 184 statements exactly. The device copy measured 11,871 characters. The ledger tab measured 921 rows and about 1.08 million characters, roughly 5,900 characters per statement. The full 1,096-statement run was not completed, so figures at that size are linear estimates only.

The same run left 8 of the 181 statements without their Bank tab. The ledger rows held every source, so no record was lost, but the account screen still reported the views as current. Mirror writes are best effort and their retry queue lives in memory, so a reload or a lost later write drops it. Connection now compares the retained source dates with the owned Bank tabs and queues the atomic organization when any is missing. Organize rebuilt the 8 tabs on the live workbook but reported that organization could not be confirmed. Its single atomic batch for about 180 tabs ended after 32 seconds, just past the browser's 30-second request limit, and Google applied it after the app had stopped waiting. The app had no way to check: a lost answer always read as unconfirmed. Each organization batch now also replaces a run marker holding a new identifier. When the answer is lost, the app reads the marker back at once and again after 5, 15 and 30 seconds. Because the batch is atomic, finding its own identifier proves the whole batch applied. If it is never found, the result stays unconfirmed and the batch is never resent. This read-back is covered by synthetic tests only; it has not yet been observed against real Google. Since 2026-12-27 this holds only for a workbook that keeps Bank tabs and has no statement archive ([The lean workbook](../operations/spreadsheet-organization.md#the-lean-workbook)).

The reader supports existing version 3 history and the ordered proposal format. On 2026-11-29 the owner opened the production cadence gate (`allowDenseWrites` in `browser-session.ts`): the first dated save promotes the owner's checked history to the dated format, and an older app copy then reads it as damaged and must be updated. The owner waived the full 1,096-statement proof, a live device-copy restore, two-account and two-device proofs and old-reader support, as the only user; they remain unproven. Google documents append placement and the limits of batch atomicity under collaboration. [AppendCellsRequest](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/request#AppendCellsRequest) and [spreadsheets.batchUpdate](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate).

### 7.4 Ordered monthly proposals

The monthly writer appends one complete schema 5 proposal per save. Its seal covers the predecessor, the logical reference offset, the revision records and the command receipt. The first valid proposal in Sheets append order for the current predecessor takes effect. The checked reader removes later proposals for a known predecessor from the logical history, while their physical rows remain in the sheet. A damaged seal or a missing predecessor stops validation. The logical projection preserves the version 1 and 2 snapshot and source references used by imports, attachments, restore and revision recovery. The date admission rule remains one statement per month.

The first ordered save upgrades the workbook in place and preserves its existing rows. Update other clients to read and write the upgraded workbook. The current reader checks and ignores a complete late version 1 or 2 append that arrives after the upgrade. A damaged late append fails validation. A gated dated writer can still promote the checked monthly history to the dated format when enabled.

Both writers take one last look before they send (`write-once.ts`). The rows and the list of tabs are asked for together, and the write waits for both. Changed rows are reported as stale, whatever the list says. A failure of either read is reported as not saved, because only reads were sent, and the safety receipt with the predecessor fingerprint is stored on the device only when nothing but the write is left. A receipt still without that fingerprint therefore proves that its write was never sent, for example because the app was closed during this look. When the command is not in the sheet, checking it clears such a receipt and reports the change as not recorded; a window still preparing that write then sends nothing. The write names the ledger tab by the number in that list. When the tab was deleted, or replaced by another tab of the same name, Google is expected to refuse the whole batch, as [spreadsheets.batchUpdate](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate) describes for an invalid request; when it was only renamed, the rows land in the renamed tab. The app reports both as unknown, never as saved, because the read-back does not find the save. This is covered by synthetic tests only.

The 2026-11-29 live race used two already saved version 1 months in a private synthetic Google workbook. Two isolated Chrome profiles on one Mac, signed into one authorized account, passed preflight on the same predecessor and sent different cash decisions for the same new statement month. Google acknowledged both appends with HTTP 200. One reviewer saw a checked save and the other saw a stale review. Both profiles converged on the same revision and figures. Direct read-back preserved the original rows byte for byte and elected one of the two racing receipts with its source and cash decisions. All three effective sources replayed exactly. A later date in the winning month was refused before sending a write. The following month saved successfully and all four sources replayed exactly.

## 8. What "live" means

The app reads committed Google data on connect/open, after a confirmed write, on explicit refresh, and on foreground/reconnect using a bounded freshness policy. A lightweight revision check can avoid repeatedly transferring all history.

This is **not** promised real-time push. Default monthly use does not need continuous polling; two devices may temporarily show different cached revisions. Display last successful check, committed revision and a refresh/sync state.

New bank tabs and manual source edits are unreviewed input, not automatic performance updates. A changed evidence fingerprint is surfaced for review instead of silently changing ledger values. Event triggers cannot be assumed to detect every manual/API change; the actual consistency path must work without that assumption.

An optional account-scoped offline cache remains a convenience copy. Writes and corrections need online authorisation. Expired tokens preserve review input and request reauthorisation before a command can continue. Google's browser token model uses user-granted access tokens; session/token lifetime handling requires explicit implementation. [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## 9. Privacy, hosting and operational limits

- Financial records are stored in Google, not made inherently safe by GitHub hosting. Google account security, workbook sharing, authorised script code, token handling and deployed frontend integrity remain trust boundaries.
- Audit any existing workbook sharing and **Publish to web** settings before calling the dataset private. Adding an authenticated FolioDash interface does not revoke an older public spreadsheet publication; changing that setting needs an explicit authorised action.
- This is not operator-blind storage: the user authorises application code to process Google data, and a compromised frontend or script release can misuse that authority. Do not promise that a private repository, hidden tabs or user-owned storage makes malicious updates harmless.
- No user token, original statement, extracted portfolio or workbook ID is emitted into public build artifacts, logs, URLs or shared demo configuration. Store connection choices privately/account-scoped; locators are not secrets but can still reveal personal context.
- GitHub Free Pages requires a public source repository; private-repository Pages requires an eligible plan. A private repository does not make a deployed Pages site private. Review code visibility, plan and authentication before publication. [Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- A dedicated app origin is preferable. If a shared `github.io` origin is used, its cross-project storage/service-worker trust boundary must be documented and tested; another path is not another origin.
- Google identity may require an explicitly approved Google-hosted authentication loader and CSP exception. This is a narrow provider integration, not permission for arbitrary CDN/analytics scripts.
- Request only the approved scopes and disclose their real reach. Sheets scopes apply at spreadsheet-file level, not a single hidden tab. Verify whether per-file selection can satisfy the chosen Apps Script route instead of promising narrower access than the SDK requests. [Sheets scopes](https://developers.google.com/workspace/sheets/api/scopes)
- Apps Script/Google APIs have quotas, runtimes and concurrent-execution limits. No promise of unlimited free access, instantaneous imports or a production SLA follows from avoiding a separate database. [Google quotas](https://developers.google.com/apps-script/guides/services/quotas)
- Google version history and a live workbook are not a complete independently tested backup policy. Preserve portable export/restore, evidence coverage and deletion limits from the parent ADR.

The user's local `.Monthly Exports` folder is private material outside the application/repository artifact contract. Ignore rules guard against accidental inclusion and do not make the folder private by themselves.

## 10. Feasibility and release gates

**All gates below are NOT RUN.** Documentation is not deployment evidence.

| Gate                  | Required proof                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1 Hosting            | Actual Pages plan/source visibility and origin policy are acceptable; no private data/credential in the production artifact                              |
| G2 Google auth        | Real browser consent, allowed scopes, denial, expiry/regrant and correct caller identity on Mac and Android                                              |
| G3 Runtime bridge     | Deployed synthetic API executable is callable/readable from the real PWA origin without anonymous execution, secret embedding or CORS workarounds        |
| G4 Workbook isolation | Two Google accounts, each private workbook: no access or binding leakage across users; tampered IDs and insufficient access fail closed                  |
| G5 Commit safety      | Duplicate concurrent commands, two-device stale review, partial writes, manual changes, corrupt commit and lost acknowledgement are correctly reconciled |
| G6 Read freshness     | Coherent reads survive racing commits; refresh/reconnect finds the latest confirmed revision and flags incompatible manual edits                         |
| G7 Import/migration   | Bounded synthetic Excel input and read-only legacy migration preserve money, dates, cash provenance, lifecycle and policy                                |
| G8 Recovery           | Complete portable restore, revoked access, deleted/corrupted workbook and service quota failures have tested non-destructive paths                       |
| G9 UX/performance     | Real production chart rendering, responsive install/update flow and measured read/import latency, not spreadsheet-formatting timings                     |

Start with a synthetic workbook and one authenticated read through the actual proposed browser route. Prove G2/G3 before building the full dashboard. Add a single idempotent synthetic commit and G4/G5 next. Broader user support waits for real second-account onboarding, consent/review limits and a documented maintenance path.

No real financial upload, repository publication, Sheets modification, script deployment or Google Cloud provisioning has occurred through adopting this document.
