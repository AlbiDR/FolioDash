import { storeOf } from "../../../src/adapters/google/ledger/buffered-row-sheet";
import { LEDGER_TAB } from "../../../src/adapters/google/sheets-layout";
import type { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { readLedgerRows } from "../../../src/adapters/google/workbook/ledger-rows";
import type { RecordRequest } from "../../../src/applications/import/import-model";
import { EMPTY_LEDGER } from "../../../src/core/portfolio/ledger";
import { applyImport } from "../../../src/core/statements/import-plan";

/**
 * Leaves the spreadsheet as an older version of the app did after adding earlier months: the whole `history` as one new
 * revision, which remembers the revision before it as the one to go back to. Today's app writes no such revision, but it
 * must still read one and undo it. It keeps no bank statements, so one found after an undo came back with the old revision.
 */
export async function insertedByOlderApp(
  google: FakeGoogle,
  workbookId: string,
  history: readonly RecordRequest[],
  revision: string,
): Promise<void> {
  const read = await readLedgerRows(google.client, google.token, workbookId);
  const tab = google.tab(workbookId, LEDGER_TAB);
  if (!read.ok || "notALedger" in read.value || tab === undefined) throw new Error("The ledger tab is missing.");
  const { sheet, store } = storeOf(read.value.rows);
  const before = store.load();
  if (before.status !== "ok") throw new Error(before.message);

  let state = EMPTY_LEDGER;
  for (const { statement, date, commands } of history) {
    const applied = applyImport(state, statement, date, commands, revision);
    if (!applied.ok) throw new Error(JSON.stringify(applied.issues));
    state = applied.state;
  }
  const receipt = { commandId: `${revision}-command`, revision, requestHash: "synthetic" };
  store.publishWithSources(state, receipt, [], before.state.revision);
  tab.rows.push(...sheet.monthlyProposal().map((row) => [row.revision, row.type, row.payload, row.checksum]));
  tab.rowCount = Math.max(tab.rowCount, tab.rows.length);
}
