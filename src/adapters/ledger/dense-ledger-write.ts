import type { SourceRecord } from "../../applications/import/statement-source";
import type { CommandReceipt } from "../../applications/ledger/ledger-service";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";
import type { LedgerState } from "../../core/portfolio/ledger";
import { demand, recordsChecksum } from "./row-ledger-decode";
import { type LedgerRow, SAFE_CELL_LENGTH } from "./row-ledger-record";

export interface DenseHead {
  readonly state: LedgerState;
  readonly rowCount: number;
  readonly checksum: string | null;
  readonly receipts: ReadonlyMap<string, CommandReceipt>;
}

/** The most one write may carry when it holds more than one statement. */
export const MAX_WRITE_BYTES = 1_750_000;
export const SOURCE_PIECE = 20_000;

export function demandOneWrite(rows: readonly LedgerRow[], message: string): void {
  const encoder = new TextEncoder();
  const bytes = rows.reduce((total, row) => total + encoder.encode(JSON.stringify(row)).length + 192, 0);
  demand(bytes <= MAX_WRITE_BYTES, message);
}

export function checkedRow(revision: string, type: LedgerRow["type"], data: unknown): LedgerRow {
  const payload = canonicalJson(data);
  demand(payload.length <= SAFE_CELL_LENGTH, "A dense ledger record exceeds the safe cell size.");
  return { revision, type, payload, checksum: sha256Hex(payload) };
}

export function preservesPrefix<T>(earlier: readonly T[], next: readonly T[]): boolean {
  return (
    earlier.length <= next.length &&
    earlier.every((item, index) => item === next[index] || canonicalJson(item) === canonicalJson(next[index]))
  );
}

export function commitRow(receipt: CommandReceipt, payload: readonly LedgerRow[]): LedgerRow {
  return {
    ...checkedRow(receipt.revision, "COMMIT", {
      count: payload.length,
      commandId: receipt.commandId,
      requestHash: receipt.requestHash,
    }),
    checksum: recordsChecksum(payload),
  };
}

export function sourceRows(revision: string, source: SourceRecord | undefined): LedgerRow[] {
  if (source === undefined) return [];
  const text = canonicalJson(source);
  const count = Math.ceil(text.length / SOURCE_PIECE);
  return Array.from({ length: count }, (_, k) =>
    checkedRow(revision, "SOURCE", {
      k,
      n: count,
      d: text.slice(k * SOURCE_PIECE, (k + 1) * SOURCE_PIECE),
    }),
  );
}
