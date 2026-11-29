import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import type { LedgerStore, ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import type { RemoteCommit } from "../ledger-results";
import { type RestClient, type RestFailure, wroteNothing } from "../rest";
import { isOrderedDenseProposal } from "../../ledger/dense-ledger-rows";
import type { LedgerRow } from "../../ledger/row-ledger-record";
import { appendLedgerRows, nextRestoreGeneration, readLedgerRows } from "../workbook/ledger-rows";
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
 * more that nobody else wrote in the meantime, then claims that predecessor and
 * appends rows in one atomic request. Only a refusal Google made before doing
 * anything counts as "not written"; a lost answer is unknown and is resolved by reading the sheet,
 * never by trying again.
 */
export async function writeOnce(
  deps: WriteDeps,
  accessToken: string,
  workbookId: string,
  operate: (environment: ServiceEnvironment) => { readonly result: RemoteCommit; readonly wrote: boolean },
  kind?: "restore",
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
  try {
    prepared = operate(environment);
  } catch {
    return { status: "not-committed", message: "The change could not be prepared. Nothing was sent." };
  }
  const { result, wrote } = prepared;
  if (!wrote) return result;

  const ordered = isOrderedDenseProposal(sheet.pending);
  let restoreGeneration = 0;
  if (kind === "restore" && !ordered) {
    const generation = await nextRestoreGeneration(deps.rest, accessToken, workbookId, before.value.rows);
    if (!generation.ok) return notWritten(generation.failure);
    restoreGeneration = generation.value;
  }
  // Nothing has been written yet. Make sure the sheet has not changed since it was read.
  // For restore this check follows the claim lookup, so a claim from a fresh winner cannot look historic.
  const again = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!again.ok) return notWritten(again.failure);
  if ("notALedger" in again.value || !exactRows(again.value.rows, before.value.rows)) return { status: "stale" };

  if (deps.beforeRevisionWrite !== undefined && !deps.beforeRevisionWrite(sha256Hex(canonicalJson(before.value.rows))))
    return { status: "not-committed", message: "The safety receipt could not be stored. Nothing was sent." };

  const sent = await appendLedgerRows(
    deps.rest,
    accessToken,
    workbookId,
    sheet.pending,
    before.value.rows,
    restoreGeneration,
  );
  if (ordered) {
    if (!sent.ok && wroteNothing(sent.failure)) return notWritten(sent.failure);
    // An HTTP acknowledgement only confirms arrival. Accept the receipt elected by the checked log.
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
  if (sent.ok) {
    const verified = await readLedgerRows(deps.rest, accessToken, workbookId);
    if (!verified.ok || "notALedger" in verified.value) return { status: "unknown", message: LOST };
    const loaded = checkedStore(verified.value.rows).load();
    const expected = store.load();
    if (
      loaded.status !== "ok" ||
      expected.status !== "ok" ||
      !exactRows(verified.value.rows.slice(0, before.value.rows.length + sheet.pending.length), [
        ...before.value.rows,
        ...sheet.pending,
      ])
    )
      return { status: "unknown", message: LOST };
    return result;
  }
  if (
    sent.failure === "unexpected" ||
    (makeStore !== undefined && (sent.failure === "network" || sent.failure === "unavailable"))
  ) {
    // A duplicate predecessor marker is refused atomically. Only report a stale
    // review when a valid different winner is visible and our revision is absent.
    const check = await readLedgerRows(deps.rest, accessToken, workbookId);
    if (check.ok && !("notALedger" in check.value)) {
      const checked = checkedStore(check.value.rows);
      if (checked.load().status === "ok" && !exactRows(check.value.rows, before.value.rows)) {
        try {
          const reconciled = operate({ store: checked, withLock: (action) => action(), newRevision: deps.newRevision });
          if (!reconciled.wrote) return reconciled.result;
        } catch {
          return { status: "unknown", message: LOST };
        }
      }
    }
  }
  return sent.failure === "unavailable" || sent.failure === "network" || sent.failure === "unexpected"
    ? { status: "unknown", message: LOST }
    : notWritten(sent.failure);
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
