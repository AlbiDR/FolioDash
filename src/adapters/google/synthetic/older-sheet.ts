import { type PresentStatement, readAllDirect, statementTab } from "../direct-ledger";
import { writeGridTabs } from "../google-workbook";
import { parseStoredSheet } from "../../../core/statements/raw-sheet";
import type { FakeGoogle } from "./fake-google";

/** Gives the made-up spreadsheet a tab for each bank statement, as every version did before the statement archive. */
export async function addBankTabs(google: FakeGoogle, workbookId: string, present: PresentStatement): Promise<void> {
  const read = await readAllDirect(google.client, google.token, workbookId, true);
  if (read.status !== "ok") throw new Error("The made-up history could not be read.");
  const tabs = read.sources.flatMap((source) => {
    const sheet = parseStoredSheet(source.sheet);
    return sheet === null ? [] : [statementTab({ date: source.date, sheet }, present)];
  });
  const written = await writeGridTabs(google.client, google.token, workbookId, tabs);
  if (!written.ok) throw new Error("The made-up bank tabs could not be written.");
}
