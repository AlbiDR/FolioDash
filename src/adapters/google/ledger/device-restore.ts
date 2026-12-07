import type { CallFailure, Workbook } from "../../../applications/session/session-model";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { type LedgerState, hasDenseHistory, parseLedgerState } from "../../../core/portfolio/ledger";
import { sha256Hex } from "../../../core/integrity/sha256";
import { readDenseHistory } from "../../ledger/dense-ledger-rows";
import { type LedgerRow, type RowLedgerStore } from "../../ledger/row-ledger-store";
import { type WorkbookIdentity, createWorkbook, findWorkbook } from "../google-workbook";
import { readLedgerRows } from "../workbook/ledger-rows";
import { storeOf } from "./buffered-row-sheet";
import { DenseStore } from "./dense-store";
import { type WriteDeps, writeOnce } from "./write-once";

export type RestoreResult =
  | { readonly status: "restored"; readonly workbook: Workbook; readonly ledger: LedgerState }
  | { readonly status: "invalid" }
  /** The spreadsheet already holds saved statements; restoring would mix two histories, so it was refused. */
  | { readonly status: "not-empty" }
  | { readonly status: "stale"; readonly workbook: Workbook }
  | { readonly status: "unknown"; readonly workbook: Workbook }
  | { readonly status: "failed"; readonly failure: CallFailure; readonly workbook: Workbook | null };

/**
 * Writes a whole ledger, taken from this device's copy, into a spreadsheet: a new
 * one, or an existing one that holds no statements. The copy is validated first
 * and read back afterwards. It is only ever called after the person confirms.
 */
export async function restoreDirect(
  deps: WriteDeps & { readonly workbookIdentity?: WorkbookIdentity },
  accessToken: string,
  copy: LedgerState,
  into: Workbook | null,
  allowDenseWrites = false,
): Promise<RestoreResult> {
  const valid = parseLedgerState(copy, allowDenseWrites ? "valuation-date" : "monthly");
  if (valid === null || valid.snapshots.length === 0) return { status: "invalid" };
  const dense = hasDenseHistory(valid);

  let workbook = into;
  // An uncertain first attempt may already have created and tagged a recovery destination.
  if (workbook === null) {
    const found = await findWorkbook(deps.rest, accessToken, deps.workbookIdentity);
    if (!found.ok) return { status: "failed", failure: found.failure, workbook: null };
    workbook = found.value;
  }
  if (workbook === null) {
    const created = await createWorkbook(deps.rest, accessToken, deps.workbookIdentity);
    if (!created.ok) return { status: "failed", failure: created.failure, workbook: null };
    workbook = { id: created.value.id, url: created.value.url };
  }

  const requestHash = sha256Hex(canonicalJson(valid));
  // One revision per copy, so a retry recognises its own earlier write instead of drawing a new one.
  const revision = `device-recovery-${requestHash}`;
  const expected = { ...valid, revision };
  const receipt = { commandId: `restore-${revision}`, revision, requestHash };
  const result = await writeOnce(
    deps,
    accessToken,
    workbook.id,
    ({ store }) => {
      const current = store.load();
      if (current.status !== "ok") return { result: { status: "refused", message: current.message }, wrote: false };
      const prior = store.findCommand(receipt.commandId);
      if (prior !== null && prior.revision === receipt.revision && prior.requestHash === receipt.requestHash)
        return { result: { status: "already-committed", revision }, wrote: false };
      if (current.state.snapshots.length > 0)
        return {
          result: { status: "rejected", messages: ["The spreadsheet already holds statements."] },
          wrote: false,
        };
      if (prior !== null)
        return { result: { status: "refused", message: "The recovery identifier is already in use." }, wrote: false };
      store.publish(expected, receipt);
      return { result: { status: "committed", revision }, wrote: true };
    },
    dense ? (sheet) => new DenseStore(sheet, "restore") : undefined,
  );
  if (result.status === "rejected") return { status: "not-empty" };
  if (result.status === "stale") return { status: "stale", workbook };
  if (result.status === "not-sent") return { status: "failed", failure: result.failure, workbook };
  if (result.status !== "committed" && result.status !== "already-committed" && result.status !== "unknown")
    return { status: "failed", failure: "unexpected", workbook };

  const readBack = await readLedgerRows(deps.rest, accessToken, workbook.id);
  if (!readBack.ok || "notALedger" in readBack.value) return { status: "unknown", workbook };
  const ledger = dense
    ? confirmedDenseRestore(readBack.value.rows, expected, receipt)
    : confirmedRestore(storeOf(readBack.value.rows).store, expected, receipt);
  return ledger === null ? { status: "unknown", workbook } : { status: "restored", workbook, ledger };
}

function confirmedRestore(
  store: RowLedgerStore,
  expected: LedgerState,
  receipt: { readonly commandId: string; readonly revision: string; readonly requestHash: string },
): LedgerState | null {
  const latest = store.load();
  if (latest.status !== "ok") return null;
  const committed = store.findCommand(receipt.commandId);
  if (committed?.revision !== receipt.revision || committed.requestHash !== receipt.requestHash) return null;
  const saved = store.loadRevision(receipt.revision);
  if (saved.status !== "ok" || canonicalJson(saved.state) !== canonicalJson(expected)) return null;
  return latest.state;
}

function confirmedDenseRestore(
  rows: readonly LedgerRow[],
  expected: LedgerState,
  receipt: { readonly commandId: string; readonly revision: string; readonly requestHash: string },
): LedgerState | null {
  try {
    const latest = readDenseHistory(rows);
    const committed = latest.receipts.get(receipt.commandId);
    if (committed?.revision !== receipt.revision || committed.requestHash !== receipt.requestHash) return null;
    const end = rows.findIndex((row) => row.type === "COMMIT" && row.revision === receipt.revision);
    if (end < 0) return null;
    const restored = end + 1 === rows.length ? latest : readDenseHistory(rows.slice(0, end + 1));
    return canonicalJson(restored.state) === canonicalJson(expected) ? latest.state : null;
  } catch {
    return null;
  }
}
