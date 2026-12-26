import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import type { LedgerStore, ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import type { RemoteCommit } from "../ledger-results";
import { type RestClient, type RestFailure, wroteNothing } from "../rest";
import type { LedgerRow } from "../../ledger/row-ledger-record";
import { appendLedgerRows, findLedgerSheet, readLedgerRows } from "../workbook/ledger-rows";
import { type BufferedRowSheet, storeOf } from "./buffered-row-sheet";
import type { Operation } from "./operation-outcome";

/** The part of the direct dependencies that one guarded write uses. */
export interface WriteDeps {
  readonly rest: RestClient;
  readonly newRevision: () => string;
  readonly beforeRevisionWrite?: (fingerprint: string) => boolean;
}

const LOST = "This may or may not have been saved. Check what happened before trying again.";

function exactRows(left: readonly LedgerRow[], right: readonly LedgerRow[]): boolean {
  return (
    left.length === right.length &&
    left.every((row, index) => {
      const item = right[index];
      return (
        item !== undefined &&
        row.revision === item.revision &&
        row.type === item.type &&
        row.payload === item.payload &&
        row.checksum === item.checksum
      );
    })
  );
}

/**
 * Runs one ledger operation in memory against the rows already stored, checks once
 * more that nobody else wrote in the meantime, then appends one complete proposal.
 * The checked ledger elects the first proposal for the predecessor. Resolve uncertain outcomes
 * by reading the sheet.
 */
export async function writeOnce(
  deps: WriteDeps,
  accessToken: string,
  workbookId: string,
  operate: Operation,
  makeStore?: (sheet: BufferedRowSheet) => LedgerStore,
): Promise<RemoteCommit> {
  const before = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!before.ok) return notWritten(before.failure);
  if ("notALedger" in before.value)
    return { status: "refused", message: "This is not a FolioDash spreadsheet, so nothing was saved." };

  const initial = storeOf(before.value.rows);
  const { sheet } = initial;
  const store = makeStore?.(sheet) ?? initial.store;
  function checkedStore(rows: readonly LedgerRow[]): LedgerStore {
    const checked = storeOf(rows);
    return makeStore?.(checked.sheet) ?? checked.store;
  }
  const environment: ServiceEnvironment = { store, withLock: (action) => action(), newRevision: deps.newRevision };
  let prepared: ReturnType<typeof operate>;
  let pending: readonly LedgerRow[];
  try {
    prepared = operate(environment);
    if (!prepared.wrote) return prepared.result;
    pending = makeStore === undefined ? sheet.monthlyProposal() : sheet.pending;
  } catch {
    return { status: "not-committed", message: "The change could not be prepared. Nothing was sent." };
  }
  const { result } = prepared;
  // The preflight avoids sending a proposal already known to be stale. The tab's number is asked for beside it, and the
  // write waits for both. The rows are judged first: a changed sheet is stale whatever the listing says, and a listing
  // left behind holds its own failure as a result, so nothing is thrown unheard.
  const rereading = readLedgerRows(deps.rest, accessToken, workbookId);
  const finding = findLedgerSheet(deps.rest, accessToken, workbookId);
  const again = await rereading;
  if (!again.ok) return notWritten(again.failure);
  if ("notALedger" in again.value || !exactRows(again.value.rows, before.value.rows)) return { status: "stale" };
  const ledger = await finding;
  // Only reads were sent so far, so a failed listing is known not to have saved anything.
  if (!ledger.ok) return notWritten(ledger.failure);

  // The receipt says that a write may be on its way, so it is stored only now, when nothing but the write is left.
  if (deps.beforeRevisionWrite !== undefined && !deps.beforeRevisionWrite(sha256Hex(canonicalJson(before.value.rows))))
    return { status: "not-committed", message: "The safety receipt could not be stored. Nothing was sent." };

  const sent = await appendLedgerRows(
    deps.rest,
    accessToken,
    workbookId,
    ledger.value,
    pending,
    before.value.rows,
    true,
  );
  if (!sent.ok) {
    if (wroteNothing(sent.failure)) return notWritten(sent.failure);
    if (makeStore === undefined && (sent.failure === "network" || sent.failure === "unavailable"))
      return { status: "unknown", message: LOST };
  }

  // A successful response acknowledges arrival. The checked log determines which receipt committed.
  const observed = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!observed.ok || "notALedger" in observed.value) return { status: "unknown", message: LOST };
  const checked = checkedStore(observed.value.rows);
  if (checked.load().status !== "ok") return { status: "unknown", message: LOST };
  try {
    const elected = operate({ ...environment, store: checked });
    if (!elected.wrote) {
      if (
        sent.ok &&
        result.status === "committed" &&
        elected.result.status === "already-committed" &&
        result.revision === elected.result.revision
      )
        return result;
      return elected.result;
    }
  } catch {
    return { status: "unknown", message: LOST };
  }
  return { status: "unknown", message: LOST };
}

function notWritten(failure: RestFailure): RemoteCommit {
  if (failure === "unauthorised" || failure === "forbidden" || failure === "not-found")
    return { status: "not-sent", failure };
  return {
    status: "not-committed",
    message:
      failure === "network" || failure === "unavailable"
        ? "Google could not be reached, so nothing was saved. You can safely try again."
        : "Nothing was saved. You can safely try again.",
  };
}
