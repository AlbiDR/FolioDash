import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import type { LedgerStore, ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import type { RemoteCommit } from "../ledger-results";
import { type RestClient, type RestFailure, wroteNothing } from "../rest";
import type { LedgerRow } from "../../ledger/row-ledger-record";
import { appendLedgerRows, readLedgerRows } from "../workbook/ledger-rows";
import { type BufferedRowSheet, storeOf } from "./buffered-row-sheet";

/** The part of the direct dependencies that one guarded write uses. */
export interface WriteDeps {
  readonly rest: RestClient;
  readonly newRevision: () => string;
  readonly beforeRevisionWrite?: (fingerprint: string) => boolean;
}

const LOST = "The save may or may not have been recorded. Check what happened before trying again.";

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
  operate: (environment: ServiceEnvironment) => { readonly result: RemoteCommit; readonly wrote: boolean },
  makeStore?: (sheet: BufferedRowSheet) => LedgerStore,
): Promise<RemoteCommit> {
  const before = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!before.ok) return notWritten(before.failure);
  if ("notALedger" in before.value)
    return { status: "refused", message: "This spreadsheet is not a FolioDash ledger, so nothing was saved." };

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
  // The preflight avoids sending a proposal already known to be stale.
  const again = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!again.ok) return notWritten(again.failure);
  if ("notALedger" in again.value || !exactRows(again.value.rows, before.value.rows)) return { status: "stale" };

  if (deps.beforeRevisionWrite !== undefined && !deps.beforeRevisionWrite(sha256Hex(canonicalJson(before.value.rows))))
    return { status: "not-committed", message: "The safety receipt could not be stored. Nothing was sent." };

  const sent = await appendLedgerRows(deps.rest, accessToken, workbookId, pending, before.value.rows, true);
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
        ? "Google could not be reached, so nothing was saved. It is safe to try again."
        : "Nothing was saved. It is safe to try again.",
  };
}
