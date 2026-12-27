import { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { syntheticSheet } from "../../../tests/fixtures/synthetic-fideuram-sheet";
import { readyWorkbook } from "../../../tests/fixtures/google-adapters/direct-ledger-support";
import { statementTab } from "../../../src/adapters/google/direct-ledger";
import { ORGANIZATION_GROUP_TABS, writeGridTabs } from "../../../src/adapters/google/google-workbook";
import { presentStatement } from "../../../src/adapters/fideuram/fideuram-presentation";
import { fromSpreadsheetSerial, parseIsoDate, toSpreadsheetSerial } from "../../../src/core/values/iso-date";

/**
 * How a daily history grows the Google workbook, from the app's own Bank tab builder and organizer against the
 * in-memory Google. It measures what is knowable offline: the cells a tab occupies, the size and number of
 * organization batches, and how many years of daily imports fit under Google's cell limit.
 * It cannot measure Google's own time or quota: a live synthetic workbook is needed for that.
 */
const CELL_LIMITS = [10_000_000, 20_000_000] as const;
const CELLS_IN_OTHER_TABS = 20_000; // a generous allowance for the ledger, portfolio view and expense tabs

const start = parseIsoDate("2026-01-01");
if (start === null) throw new Error("synthetic start date");
const sheet = syntheticSheet();
const dates = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const day = fromSpreadsheetSerial(toSpreadsheetSerial(start) + index, false);
    if (day === null) throw new Error("synthetic date");
    return day;
  });

const one = statementTab({ date: start, sheet }, presentStatement).grid;
const cellsPerTab = one.cells.length * one.widths.length;
console.log(
  `One synthetic Bank tab: ${String(one.cells.length)} rows x ${String(one.widths.length)} columns = ${String(cellsPerTab)} cells`,
);
console.log("(a real statement with more funds is taller: scale the cells per tab, the rest follows linearly)\n");

console.log("Tabs | cells    | batches | largest batch | total request size");
for (const count of [40, 181, 365, 730, 1096]) {
  const google = new FakeGoogle();
  const workbook = await readyWorkbook(google);
  const before = google.batches.length;
  const tabs = dates(count).map((date) => statementTab({ date, sheet }, presentStatement));
  const options = { completeOrganization: true, runId: `scale-${String(count)}` };
  const written = await writeGridTabs(google.client, google.token, workbook.id, tabs, options);
  if (!written.ok) throw new Error(`organization of ${String(count)} tabs failed`);
  const sizes = google.batches.slice(before).map((requests) => JSON.stringify(requests).length);
  const largest = Math.max(...sizes);
  console.log(
    `${String(count).padStart(4)} | ${String(count * cellsPerTab).padStart(8)} | ${String(sizes.length).padStart(7)} | ${(largest / 1024).toFixed(0).padStart(9)} KiB | ${(sizes.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KiB`,
  );
}

const perYear = 365 * cellsPerTab;
console.log(`\nOne daily import a year adds about ${perYear.toLocaleString("en")} cells.`);
for (const limit of CELL_LIMITS)
  console.log(
    `Years until ${limit.toLocaleString("en")} cells: about ${String(Math.floor((limit - CELLS_IN_OTHER_TABS) / perYear))}`,
  );
console.log(`\nA full organization writes at most ${String(ORGANIZATION_GROUP_TABS)} tabs per batch.`);
