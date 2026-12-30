// Months as an import saves them: read from a synthetic bank sheet, which is kept beside the statement.
import type { RecordRequest } from "../../../src/applications/import/import-model";
import type { RawSheet } from "../../../src/core/statements/raw-sheet";
import { ZERO_CENTS } from "../../../src/core/values/money";
import { interpretStatement } from "../../../src/interfaces/web/app/session/interpret-statement";
import { OPENING, februarySheet, januarySheet } from "../saved-months";
import { date } from "./session-test-support";

export function monthFrom(day: string, sheet: RawSheet, commands: RecordRequest["commands"]): RecordRequest {
  const read = interpretStatement(sheet);
  if (!read.ok) throw new Error("The synthetic bank sheet was refused.");
  return { date: date(day), statement: read.statement, commands, source: { sheetName: "S", sheet } };
}

export const bankJanuary = monthFrom("2026-01-31", januarySheet(), OPENING);
/** The month after, in which no money moved. */
export const bankFebruary = monthFrom(
  "2026-02-28",
  februarySheet(),
  OPENING.map(({ isin }) => ({ isin, action: "Keep", moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, comment: "" })),
);
