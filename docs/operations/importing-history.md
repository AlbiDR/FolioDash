# Starting a portfolio from Excel history

How a new person builds a portfolio history from bank Excel exports (or manual entry), and the review, saving and recovery rules behind it: file reading, date and preflight checks, the money-movement questions, older statements, an import left unfinished, interruption handling and the evidence recorded so far. Financial calculations stay in the canonical kernel; this page describes the import flow around it.

Status: **Implemented and checked with synthetic automated and headless Chrome tests. A synthetic Google save/read-back/replay run passed from the Android emulator on 2026-11-04, and an isolated authenticated insertion and recovery run passed on 2026-11-16; physical-device and deployed-origin acceptance remain NOT RUN. See [acceptance evidence](onboarding-acceptance.md).**

## User journey

A new user connects Google, then adds statements on Import. **Everything goes into one list (FD-041)**: bank files and typed months, in any order, as often as needed, older or newer than what is saved. Add your history opens it, and so does choosing several files. One statement alone keeps its own shorter way, by file or by hand, and points to the list when its day is before a saved one.

Both Bank statements and Whole history accept multiple `.xlsx` exports or a workbook containing a bank statement on each sheet. Whole history always uses the complete history review. A single file with several sheets also enters that review automatically. A single-sheet file retains the existing single-statement review, and manual entry remains available.

Without a connected spreadsheet the page says so first: nothing is saved until one is connected. The import screen also offers Google connection in place, so a person who chooses files first can connect without navigating away from the review. A denied or failed connection keeps the review visible. Real OAuth behavior is still a separate acceptance gate.

No prepared JSON is required. Importing an existing FolioDash JSON history remains available under an advanced disclosure on Whole history. A JSON export/backup action is still not implemented; accepting JSON does not imply a complete portable backup workflow.

1. **Read locally.** Each file uses the existing bounded XLSX reader and Fideuram interpreter. Original XLSX bytes are not uploaded. A file that cannot be read, or holds no statement, is set aside by name and the others go on; another file can be chosen in its place. A problem inside a bank sheet names the fund, says what the figures make and what the file says, and stands at that statement.
2. **Your history.** Every statement is one row of a list, oldest first, with its day, its file and where it stands: Ready, Needs you or Left out. What is certain is settled and said: an identical copy of the same day is left out, and so is a day that is already saved, with the way there ("Edit"). An older day is as good as a newer one. Without a connected spreadsheet statements can only follow each other, so there an older one is left out and says to connect Google first. What is not certain is asked in the row, and Continue waits for it.
   - **Which day.** The file's own creation date is proposed. It is asked when the file's name points to another day or month, when the file only says when it was last saved, when there is no date, or when it is after today. A full date in a sheet name can propose its date: `YYYY-MM-DD`, `DD-MM-YYYY` or `DD.MM.YYYY`. A workbook's creation date is never assigned to its individual sheets. A date being typed counts only once Use this date is pressed.
   - **Missing months.** The months without a statement between two that have one stand in the list by name. They can be typed there, or left as they are.
   - **Typed months.** Type a month asks for the day, then for the value of every fund held around that day. It can be changed in the list until it is saved. A day that is already saved is refused at once.
   - **A typed month and a file for the same day**: the row says where the two differ, and asks which one to use.
   - **Two statements for one day**, or for one month where statements are monthly: leave one out or change its day.
   - **Two days with exactly the same figures**, when the person gave one of the days: Both days are right, another day, or leave one out. It is not asked when both days come from the files, because nothing moves over a weekend.
   - **A file that is itself wrong**: choose the bank's file in its place, type that month, or leave it out.
3. **The same fund.** When a fund was typed without an ISIN and the file lists a new fund with one, the review asks whether they are the same before any question about money. A yes keeps one fund with its history: the save records which ISIN the fund is listed under (`listedAs`), and the bank's sheet is stored as the bank wrote it. A fund typed by name that a saved statement lists under an ISIN is asked about too: typing the ISIN joins them. Two funds already saved apart are not joined (FD-039).
4. **The money, on one page (FD-040).** The app compares the share counts of the statements, oldest first and starting from the last saved one, and shows what it found for the person to confirm. Every figure it works out says so, can be changed, and becomes a question again when it is cleared. Nothing is recorded until the person continues.
   - **A saved statement after an older one.** Its values never change. What was put in by then stays the same too, so the page shows what is left to have moved between the two, and it can be changed.
   - **The start.** Shares at their average cost, for each fund. A fund bought in another currency is worked out at the exchange rate the file says it was bought at. Fees are not in it, so the page asks for a correction. A fund without a cost is asked.
   - **More shares.** What they cost now less what they cost before. More shares that cost no more altogether, such as a split, give 0.
   - **Fewer shares.** How many, and what they are worth at the statement's price. What was received is asked: the file does not say it.
   - **The same shares.** One question covers every statement where nothing changed, payouts included, because a cash payout does not show in a share count: did you buy or sell any funds? "No" answers for all of them. "Yes" opens where it happened and adds the amounts of any fund on any statement, and then the question is asked again of the rest.
   - **No share counts.** Statements in a row that do not list them are asked about once. If something was bought or sold, each of their funds is asked.
   - **New, sold, returning and zero-value funds** keep their own questions, at the statement where they appear.
   - **Money the reader has no rule for** is left out with one answer for all the files. The answer says what follows: "Yes" goes on without that money, "No" says to enter the values by hand.
5. **Confirm the complete history.** The final screen lists the statements with the money each one records, and explains that saving includes their sheet contents and reviewed cash decisions in the user's private Google spreadsheet. No financial writes occur before this confirmation.
6. **Save and read back.** Each statement is one save, oldest first, with a distinct retained command ID for each statement and the revision returned by the preceding save. The whole selection is not one transaction. Earlier confirmed statements remain saved if a later statement stops.

## The mess test

`tests/regression/messy-files.test.ts` breaks synthetic bank sheets by rule: every cell in every wrong form, and every row and column lost, repeated, moved or sorted, once and twice over. It judges the result and not the mistake: what is accepted must hold the true figures or say what is different. Known limits, because nothing in one file can show them:

- In the very first statement, two funds with their names or ISINs exchanged, or an ISIN mistyped into another valid one. The next statement brings it up.
- A slip in the last decimals of the shares, which the bank's own rounding of the price hides. No euro amount changes.
- A wrong but readable average cost. No result uses it by itself, but the money page offers amounts worked out from it, for the person to check. A cost whose one mark can mean decimals or thousands (`1,234`) is read the way the price of the same fund is written, once its shares and value have proven that price. Without that proof it is left out, and the review says so.
- A believable amount typed by hand. The review shows what it leads to.

The sheets are made by the test. Files saved by Numbers, Google Sheets or Excel themselves have not been tried.

## Interruption and recovery

- A known failure before commit can resume with the same command ID. Confirmed statements are not sent again.
- A lost response or a saved statement whose ledger could not be reloaded stops the sequence. Check what happened reads the command outcome without writing. Only a recorded/read-back result or a confirmed not-recorded result allows continuation.
- A stale revision requires a new review against current history. Rejected or damaged history stops the run and offers no automatic retry.
- The original revision is checked again before sending a reviewed selection or resuming it. Background/session changes cannot silently rebase the reviewed financial decisions.
- While reviewing, saving or reconciling an uncertain outcome, the Excel selector and competing import method are disabled. Internal navigation and hash-route changes preserve the active review, and the advanced JSON importer is unavailable. Browser unload protection requests the browser's normal leave-page prompt. Closing or reloading anyway discards the in-memory draft; no durable draft or background continuation is claimed.
- Returning to selection explicitly resets the review. Previously confirmed saves stay in the spreadsheet and are left out by themselves when the same files are chosen again.

## Bounds and local evidence

The selection is provisionally bounded to 240 files, 60 MiB of compressed input, 240 recognized statements and 300,000 retained cells. Files are parsed sequentially to bound peak decompression; each file also retains the XLSX reader's existing archive/XML limits. These are local safeguards, not measured Android capacity guarantees under FD-012.

`npm run verify` includes synthetic coverage for full-date extraction, independent file dates, combined-workbook metadata exclusion, ignored-sheet disclosure, malformed/formula sheets, chronological ordering, doubtful, repeated and missing dates, identical copies, existing months, files set aside, explicit exclusions, a typed fund joined to its ISIN through a synthetic save and read-back, and selection size/cell bounds. Existing kernel, history runner and commit tests remain the financial/saving contract checks.

Local browser evidence used the actual ImportView, CashQuestions and ExcelHistoryView in headless Chrome, synthetic XLSX files built by the test fixture writer, and a remote-save stand-in using the real financial kernel. It exercised:

- Multiple original exports and a workbook with three statements, including a missing date and duplicate-date correction.
- Zero writes through all cash review steps, answers retained through previous/next navigation, and one final confirmation.
- A lost acknowledgement after commit, an unknown outcome before commit, a known failure on the second statement, saved-but-not-reloaded and stale-history outcomes. Outcome checks and continuation preserved command IDs and did not duplicate confirmed writes.
- Internal route-change protection and release of that protection after returning to selection.
- Preflight and cash-review layout at 320, 390 and 1440 CSS pixels, and completed-history layout at 320, 390, 430, 844 and 1440 pixels, with no page-level horizontal overflow.

This is simulated browser/save evidence. It does not prove live Google authorization, concurrent real-device writes, quotas, Android file selection/WebAPK behavior, iOS behavior, or support for other banks' layouts. Before release, repeat the flow with synthetic files through the real Google connection on supported Mac and Android devices, including denied/expired consent, offline interruption and recovery.

## Money-movement review

The shared manual and Excel review distinguishes starting balances from later money movements. Its first statement asks "How much have you put in?", which is net invested on the valuation date: total paid in minus all money already received. That amount is required for every fund, and a typed 0 is accepted; the card shows the gain it gives at once. A fund bought since the last statement needs its amount in the same way. Where later money is asked for, a hint sends someone who wants to fix an earlier amount to "Edit statement" under Saved statements, because adding it as new money counts it a second time. Later statements show the actual review period and explain that price changes are already reflected in fund values. The global movement question is scoped to existing funds; new funds and full sales are reviewed separately.

Every way of adding or fixing a statement asks whether you bought or sold, and calls the amounts **You paid** and **You received** (owner, 2026-12-29). A line beside the question says that switches and payouts count too. The amount fields come with EUR units and help linked to each input. Help covers contributions, partial sales, cash distributions and switches, and explicitly asks for the whole amount received rather than just the profit. A full sale asks You received. The two directions remain separate; the interface does not net them or infer them from valuation changes.

On a routine day, when every fund on the statement is one the portfolio already holds, the question offers **No**: one press that keeps every fund with no money in or out and shows what the statement comes to. **Yes, I bought or sold** returns to the full questions, and a statement with a new, missing, closed or returning fund has no quick answer. It has no quick answer either when a share count changed since the last statement: the amounts the file can tell are filled in, and the rest is asked. The multi-file history review has its own page (step 4 above). When some funds had movements, **I did not buy or sell this fund** explicitly fills both fields with zero for an unaffected fund. Blanks still block a complete preview. Changing the global choice retains entered draft amounts, but a preview answered No ignores them under the existing canonical command rules. Nothing is saved from the questions. **Continue** leads to **Is this right?**, which shows the value before, what was paid and received, the result, the new value and what happened in each fund in plain words such as New, Sold all and Held again. Only **Yes, save it** there saves; **No, go back** keeps the answers.

The movement pair reflows into two columns when there is room, stacks on a phone, and uses shared Presence reveal/collapse, field/button feedback and summary arrival motion. Reduced motion retains the same fields and immediate financial values. No financial calculations, command schemas, storage format, save confirmation or unknown-outcome reconciliation changed.

Synthetic browser coverage uses generated three-month history in a signed-out local production build and stops before any save. Checks cover the worked-out start, a cleared amount asked again, an unreadable amount, 200 in and 50 out added where the files show nothing, the summary that names them, answers kept when going back, control feedback on desktop/phone, 200% text overflow and reduced motion. New-fund/closure/reopening provider journeys, physical devices and screen readers remain separate acceptance work.

## Older statements

An older statement is put into its place among the saved ones. `insertStatement` ([insertion.ts](../../src/core/statements/insertion.ts)) rebuilds the history around it, and `planHistorySteps` ([history-steps.ts](../../src/applications/import/history-steps.ts)) tries every save of an import in memory first, so that what the spreadsheet would refuse is said before the first one is sent.

- **Saved values never change.** The statement that follows takes new decisions, because it now counts from the older one. The statements after it are recalculated and keep the money recorded in them. Where net invested at the latest statement changes, the last screen names the fund and both amounts.
- **One save each.** An older statement is a schema 7 rewrite, the block that also corrects an older statement (see [Changing a saved statement](#changing-a-saved-statement)): written in one append under the same expected-revision check and command receipt. Every app version that can read a correction can read it.
- **The way back** is to delete that statement under Saved statements.
- **What cannot be followed is refused**, and nothing is sent.

Up to FD-041 older months had their own way in, Add earlier history, which wrote a whole new revision of the history in the version 2 format. Its writer is removed. A history written by it is still read, and Your data still offers to go back to the revision before it. A device that holds a pending receipt of such a change still checks it, and still proposes the safety revision described in [ordered monthly proposals](../architecture/google-sheets-backend.md#74-ordered-monthly-proposals).

## A statement typed by hand

- **What happened comes first (FD-042).** The person says whether any fund was bought or sold since the last statement, and in which ones. Only those funds ask what happened, and only for the figures that belong to it.
- **A known share count is locked** in every other fund. It is shown and carried over. Where none is known yet, one can be added.
- **Three rare things stand behind Other:** a payout in cash, more shares with no money (a payout taken as shares, or a split), and buying and selling in one go.
- **The average paid is worked out:** what the old shares cost plus what was paid, over the new count; for more shares with no money, the old cost over the new count. The person can correct it. Where the old count or cost is not known it is left open and never guessed.
- **A count against the answer is questioned, never refused:** fewer or as many shares after a purchase, more after a sale. The size of a change is never judged.
- **It is kept while it is typed** (`foliodash.typed-statement.v1`), for its own spreadsheet, until it is saved, started over or the device is forgotten. It is not offered once another statement was saved after it was typed: its answers would be about the wrong time. A correction of a saved statement is not kept.

## An import left unfinished

The list, the typed months, the bank files as read and every answer are kept in this browser while they change (`foliodash.import-draft.v1`), and Import offers them again: **Go on** opens where the person was, **Discard it** asks first. They are gone once everything is saved, once they are discarded, and with Forget this device.

- They belong to the spreadsheet that was connected. Those begun without one belong to the first that is connected.
- A copy that is damaged, or of another version, is not offered. Bank files are read again from their own cells, so what an older app version made of them is never saved.
- Going back to the list keeps every answer. Each one knows the days it was given for, so where a change of the list makes it a different question, it is asked again and never taken for another.
- What was saved meanwhile is not offered again. A save nobody can answer for yet holds the page until it is checked.
- When the browser cannot keep it (storage blocked, or more than 2 million characters), the page says so, and leaving asks first.

`npm run audit:unfinished-import` runs the real page and session on a synthetic Google provider: an older month is typed, the page is closed in the middle of the questions, opened again with the answer in place, and saved once although Google's reply is lost. The one-list journey of `npm run audit:interactions` covers the controls, a real reload, 200% text and reduced motion. Neither proves a live Google session: older statements through this list have not been tried on real Google.

### Isolated Google acceptance of the former way in (2026-11-16)

This run checked the writer that is now removed. It stands as evidence for reading and restoring what it wrote.

A local acceptance build using the separately named synthetic workbook was connected by the maintainer to the test Google account. Starting with an empty synthetic portfolio, a manually entered January 2026 statement was saved, a manual December was inserted and read back after reload, and the prior January revision was restored through the confirmation control. A generated bank workbook was then inserted as December; the user-reviewed date was set to 2025-12-31 for the synthetic case. History check replayed the attached December source exactly while identifying the manual January as having no bank document.

A second manual insertion for November changed the reviewed December and January net-invested and gain figures. The app saved all three months, and history check replayed the revised bank-source decisions. After restoring the prior two-month revision, history check again replayed the original bank source exactly. This was an authenticated Google read/write/read-back and recovery run in the isolated local acceptance build, not a deployed-origin or physical-device test. It does not prove simultaneous Google writer races, uncertain-write fencing under real network failures, or full original-XLSX retention. No normal FolioDash workbook was used in this test.

In the same isolated workbook, two local browser tabs reviewed changes against the same saved history and submitted them close together: a normal February append was recorded, and the earlier-history review was rejected as stale. The resulting three-month history was healthy and replayed its one attached source. This is evidence of the observed same-browser, real-Google outcome; the timing does not establish that both requests reached Google's atomic claim concurrently, and it is not a physical two-device proof.

## Changing a saved statement

A saved statement is changed from one button, **Edit statement** (**Edit** where there is little room), at the head of every card that shows saved statements: **Saved statements** on the Import screen, a fund's Statement history and the Holdings card of Month by month. It turns each row into a tile to pick: a statement on the first two, and on Month by month a fund of the statement shown, which opens the panel on that fund. Saved statements lists the newest six until **Show all** is pressed, and its rows carry no control of their own. The panel, titled "Edit" with the date, holds the statement's fields and, under them, the two changes to the whole statement.

- **Editing the fields** corrects the statement in place. It is also how a statement is typed again by hand.
- **What had been paid in by the first statement** can be corrected there for each fund, in place of money in or out. Every later net invested, gain and total follows from it.
- **Taking a fund off one statement** is possible on the first statement that lists it, and on no later one, because every statement has to say what became of a fund still held; there the panel says so ("You already had this fund, so it can't be removed."). The fund then starts at the next statement, which takes the money recorded here as a deletion would; an opening amount counts there as money paid in. On the newest statement no other lists the fund, so nothing of it is left. It is refused where the next statement sold the fund, or where no other fund is held on this one, or sold on it. The kept bank file is not changed: the fund is marked as left out beside it, so Check saved history still agrees.
- **Use a new file** takes one Excel file and says that it takes the place of the whole statement. **Check it** goes to the Import screen, where the file is reviewed against the history before that statement, with the saved values shown beside it. The new statement may carry another date, as long as it stays between its neighbours. Nothing changes until it is saved.
- **Delete statement** asks first, in place of the fields, saying how many later statements are recalculated. On a fund's page it says that the statement is deleted for all funds.
- **Put it back** is offered beside the word "Saved", and under Saved statements while the latest change is a deletion or a replacement.

Later statements keep their values, which are the bank's. Their net invested and each fund's action are recalculated. Money recorded in a deleted statement, and its explanation, are counted in the next one, so net invested afterwards stays the same. Before a deletion or a replacement is saved, the screen says what net invested at the latest statement becomes.

A change the later statements cannot follow is refused and nothing is sent: a correction that leaves out a fund a later statement lists, one that would leave a later statement showing a sale or a purchase that was never recorded, one that would count a later sale or purchase twice or lose its result, or a date that passes the next statement. Correct or delete the later statements first.

Each change is one new revision, written in one append under the same expected-revision check, command receipt and uncertain-outcome check as a save, so it is applied whole or not at all. Nothing is deleted from the records tab: what was taken out stays in the log.

In the records tab a change to the latest statement is a schema 6 proposal, and one further back is schema 7: a header binding it to its predecessor and saying how many observations it takes back, the observations appended in their place, and the corrected bank statement if there is one. Later bank statements are kept, not rewritten; the decisions read with them are those of the recalculated statement, so Check saved history still compares like with like. An app that does not know the schema reports that it needs an update and writes nothing, so every device has to run the updated app. A history with all its statements deleted keeps its revision, which is how it is told apart from a wiped records tab. The readable page of a deleted date is left in the statement archive, and so is a Bank tab an older workbook has for it.

Checked against real Google on 2026-12-23 with the synthetic acceptance build ([isolation](onboarding-acceptance.md#isolation-before-google-access)): deleting the latest and an older statement, replacing the latest and an older one by hand (a way that editing has since taken over), and putting each back saved and survived a reload. Not covered: the Edit panel of 2026-12-29, replacing from an Excel file, a second device, and a lost connection during a change.
