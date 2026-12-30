import { command, euros } from "../ledger-builders";
import { ISIN, statementOf } from "./outcomes";

/** One January statement carrying its bank sheet: a save into an empty ledger, an attachment into one that holds it. */
export const HISTORY_FILE = JSON.stringify({
  kind: "foliodash-history",
  version: 1,
  statements: [
    {
      commandId: "synthetic-history-1",
      date: "2026-01-31",
      statement: statementOf(1000),
      commands: [command(ISIN, "Start", { openingNetInvested: euros(900) })],
      source: { sheetName: "Synthetic sheet", sheet: { rows: [], date1904: false } },
    },
  ],
});
