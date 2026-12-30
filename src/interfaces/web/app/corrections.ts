import type { SessionState } from "../../../applications/session/session-model";
import type { Corrections } from "../presentation/statement-fix/corrections";
import { overviewFor } from "./app-model";
import { overviewFromLedger } from "./session/overview-from-ledger";
import type { Session } from "./session/session";

/**
 * What a fund's page needs to correct a saved statement: only where a spreadsheet is connected and can be changed,
 * never in the signed-out demo.
 */
export function correctionsFor(
  data: SessionState,
  session: Session,
  onLock: (locked: boolean) => void,
  onNewFile: Corrections["onNewFile"],
): Corrections | undefined {
  const workbookId = data.workbook?.id;
  if (data.mode === "signed-out" || session.save.revise === undefined || workbookId === undefined) return undefined;
  return {
    ledger: data.ledger,
    save: session.save,
    workbookId,
    takenBack: data.takenBack ?? null,
    overviewOf: (ledger) =>
      ledger === data.ledger
        ? overviewFor(ledger, "recorded", data.units, data.market)
        : overviewFromLedger(ledger, "recorded", data.units, data.market),
    onLock,
    onNewFile,
  };
}
