import assert from "node:assert/strict";
import { cents, date, interpret, twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { readyWorkbook, setup } from "../../../tests/fixtures/google-adapters/direct-ledger-support";
import { commitDirect, readDirect } from "../../../src/adapters/google/direct-ledger";
import { publishDenseWorkbookArchive } from "../../../tests/fixtures/history/dense-workbook";
import { readLedgerRows } from "../../../src/adapters/google/workbook/ledger-rows";
import { prepareDenseAppend, readDenseHistory } from "../../../src/adapters/ledger/dense-ledger-rows";
import { rebuildLedger, verifyRebuild } from "../../../src/applications/import/rebuild";
import { canonicalJson } from "../../../src/core/integrity/canonical-json";
import { sha256Hex } from "../../../src/core/integrity/sha256";
import { parseStoredSheet } from "../../../src/core/statements/raw-sheet";
import { fromSpreadsheetSerial, toSpreadsheetSerial } from "../../../src/core/values/iso-date";
import { overviewFromLedger } from "../../../src/interfaces/web/app/session/overview-from-ledger";

const {
  sources: [opening, later],
} = twoSavedMonths();
assert.ok(opening && later);
const firstFund = opening.commands[0];
assert.ok(firstFund);
const start = toSpreadsheetSerial(date("2024-01-01"));
const end = toSpreadsheetSerial(date("2026-12-31"));
const sources = Array.from({ length: end - start + 1 }, (_, index) => {
  const day = fromSpreadsheetSerial(start + index, false);
  assert.ok(day);
  const item = index === 0 ? opening : later;
  const commands = item.commands.map((command) => {
    if (command.isin !== firstFund.isin) return command;
    if (day === "2024-02-29") return { ...command, moneyIn: cents(120) };
    if (day === "2024-03-01") return { ...command, moneyOut: cents(30) };
    return command;
  });
  return { ...item, commands, date: day, commandId: `synthetic-day-${String(index)}` };
});
const first = sources[0];
assert.ok(first);
const raw = parseStoredSheet(first.sheet);
assert.ok(raw);
const statement = interpret(raw);
assert.ok(statement.ok);
const { google, deps } = setup();
const workbook = await readyWorkbook(google);
assert.equal(
  (
    await commitDirect(deps, google.token, workbook.id, {
      commandId: first.commandId,
      expectedRevision: "",
      date: first.date,
      statement: statement.statement,
      commands: first.commands,
      source: { sheetName: first.sheetName, sheet: raw },
    })
  ).status,
  "committed",
);
const original = await readLedgerRows(google.client, google.token, workbook.id);
assert.ok(original.ok && "rows" in original.value);
const before = original.value.rows;
const rebuilt = rebuildLedger(sources, interpret, () => "synthetic", "valuation-date");
assert.ok(rebuilt.status === "rebuilt");
let head: ReturnType<typeof prepareDenseAppend>["head"] = readDenseHistory(before);
const archive = [...before];
for (const [index, source] of sources.entries()) {
  if (index === 0) continue;
  const revision = `synthetic-dense-${String(index)}`;
  const next = { ...rebuilt.ledger, revision, snapshots: rebuilt.ledger.snapshots.slice(0, index + 1) };
  const append = prepareDenseAppend(
    head,
    next,
    {
      revision,
      commandId: source.commandId,
      requestHash: sha256Hex(canonicalJson(source)),
    },
    source,
  );
  archive.push(...append.rows);
  head = append.head;
}
google.faults.push({ match: /:batchUpdate$/u, append: true, applyFirst: true, network: true });
const saved = await publishDenseWorkbookArchive(google.client, google.token, workbook.id, archive);
assert.ok(saved.status === "verified");
assert.equal(saved.history.state.snapshots.length, 1096);
assert.equal(saved.history.sources.length, 1096);
assert.equal(saved.history.receipts.size, 1096);
assert.equal(saved.history.state.snapshots[59]?.date, "2024-02-29");
assert.equal((await readDirect(google.client, google.token, workbook.id)).status, "update-required");
const verification = verifyRebuild(saved.history.state, saved.history.sources, interpret, "valuation-date");
assert.equal(verification.matching, 1096);
assert.deepEqual(verification.differing, []);
assert.deepEqual(verification.unreadable, []);
const overview = overviewFromLedger(saved.history.state, "recorded");
assert.equal(overview.dates.length, 1096);
assert.equal(overview.statementMonths.length, 37);
// The first statement, on 1 January 2024, closes December 2023, so the opening point is the first month.
assert.equal(overview.statementMonths[2]?.date, "2024-02-29");
assert.equal(overview.statementMonths[2].previousDate, "2024-01-31");
assert.equal(overview.statementMonths.at(-1)?.date, "2026-12-31");

const backup = await readLedgerRows(google.client, google.token, workbook.id);
assert.ok(backup.ok && "rows" in backup.value);
assert.ok(canonicalJson(backup.value.rows.slice(0, before.length)) === canonicalJson(before));
const { google: recovery, deps: recoveryDeps } = setup();
const destination = await readyWorkbook(recovery);
recovery.faults.push({ match: /:batchUpdate$/u, append: true, network: true });
assert.deepEqual(
  await publishDenseWorkbookArchive(recovery.client, recovery.token, destination.id, backup.value.rows),
  { status: "unknown", confirmedRows: 0 },
);
const restored = await publishDenseWorkbookArchive(recovery.client, recovery.token, destination.id, backup.value.rows);
assert.ok(restored.status === "verified");
assert.ok(canonicalJson(restored.history.state) === canonicalJson(saved.history.state));
assert.ok(canonicalJson(restored.history.sources) === canonicalJson(saved.history.sources));
assert.deepEqual(restored.history.receipts, saved.history.receipts);
await commitDirect(recoveryDeps, recovery.token, destination.id, {
  commandId: "legacy-must-refuse",
  expectedRevision: restored.history.state.revision,
  date: first.date,
  statement: statement.statement,
  commands: first.commands,
}).then((outcome) => {
  assert.equal(outcome.status, "refused");
});
console.log(
  JSON.stringify({
    transport: "synthetic Google",
    observations: 1096,
    monthlyRows: 37,
    retainedSources: 1096,
    receipts: 1096,
    sourceMatches: verification.matching,
    rows: archive.length,
    publishedBatches: google.batches.filter((batch) =>
      batch.some((operation) => operation["appendCells"] !== undefined),
    ).length,
    recovered: true,
  }),
);
