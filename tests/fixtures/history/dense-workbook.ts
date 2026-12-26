import { readDenseHistory, type DenseHistory } from "../../../src/adapters/ledger/dense-ledger-rows";
import type { LedgerRow } from "../../../src/adapters/ledger/row-ledger-record";
import { canonicalJson } from "../../../src/core/integrity/canonical-json";
import { appendLedgerRows, findLedgerSheet, readLedgerRows } from "../../../src/adapters/google/workbook/ledger-rows";
import type { RestClient } from "../../../src/adapters/google/rest";

const MAX_BATCH_BYTES = 750_000;

export type DenseWorkbookResult =
  | { readonly status: "verified"; readonly history: DenseHistory }
  | { readonly status: "refused" | "unknown"; readonly confirmedRows: number };

function isPrefix(earlier: readonly LedgerRow[], later: readonly LedgerRow[]): boolean {
  return (
    earlier.length <= later.length && earlier.every((row, index) => canonicalJson(row) === canonicalJson(later[index]))
  );
}

/** Groups complete revisions before writing. Estimate typed-cell encoding conservatively below the API guideline. */
function batches(rows: readonly LedgerRow[]): readonly LedgerRow[][] {
  const encoder = new TextEncoder();
  const result: LedgerRow[][] = [];
  let batch: LedgerRow[] = [];
  let revision: LedgerRow[] = [];
  let batchBytes = 0;
  let revisionBytes = 0;
  for (const row of rows) {
    revision.push(row);
    revisionBytes += encoder.encode(JSON.stringify(row)).length + 192;
    if (row.type !== "COMMIT") continue;
    if (revisionBytes > MAX_BATCH_BYTES) throw new Error("A single dense revision is too large to publish safely.");
    if (batchBytes + revisionBytes > MAX_BATCH_BYTES) {
      result.push(batch);
      batch = [];
      batchBytes = 0;
    }
    batch.push(...revision);
    batchBytes += revisionBytes;
    revision = [];
    revisionBytes = 0;
  }
  if (revision.length > 0) throw new Error("The archive ends in an interrupted revision.");
  if (batch.length > 0) result.push(batch);
  return result;
}

/**
 * Publishes a checked archive to an explicitly selected workbook for gated migration and recovery.
 * The destination must contain an exact committed prefix. Every batch uses an atomic predecessor claim
 * and is read back before the next one. A missing acknowledgement is reconciled by reading, never resending.
 */
export async function publishDenseWorkbookArchive(
  rest: RestClient,
  token: string,
  workbookId: string,
  archive: readonly LedgerRow[],
): Promise<DenseWorkbookResult> {
  const expected = readDenseHistory(archive);
  if (expected.state.snapshots.length === 0 || expected.ignoredTrailingRows !== 0)
    return { status: "refused", confirmedRows: 0 };
  const initial = await readLedgerRows(rest, token, workbookId);
  if (!initial.ok || "notALedger" in initial.value) return { status: "refused", confirmedRows: 0 };
  let observed = initial.value.rows;
  if (!isPrefix(observed, archive) || (observed.length > 0 && observed.at(-1)?.type !== "COMMIT"))
    return { status: "refused", confirmedRows: 0 };
  for (const pending of batches(archive.slice(observed.length))) {
    const nextCount = observed.length + pending.length;
    const ledger = await findLedgerSheet(rest, token, workbookId);
    if (ledger.ok) await appendLedgerRows(rest, token, workbookId, ledger.value, pending, observed);
    const checked = await readLedgerRows(rest, token, workbookId);
    if (
      !checked.ok ||
      "notALedger" in checked.value ||
      checked.value.rows.length !== nextCount ||
      !isPrefix(checked.value.rows, archive)
    )
      return { status: "unknown", confirmedRows: observed.length };
    observed = checked.value.rows;
  }
  return { status: "verified", history: readDenseHistory(observed) };
}
