import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";
import { DamagedLedger, commitOf, recordsChecksum } from "./row-ledger-decode";
import {
  type LedgerRow,
  MONTHLY_ORDERED_SCHEMA,
  REVISION_SOURCES_SCHEMA,
  SCHEMA,
  isDenseSchema,
} from "./row-ledger-record";

function demand(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DamagedLedger(message);
}

function objectOf(payload: string): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(payload);
    if (typeof data === "object" && data !== null && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    // Report invalid provider data with the same checked-read error as a wrong shape.
  }
  throw new DamagedLedger("A monthly proposal header is invalid.");
}

function logicalSchema(value: unknown): boolean {
  return value === SCHEMA || value === REVISION_SOURCES_SCHEMA;
}

function withPayload(row: LedgerRow, data: unknown): LedgerRow {
  const payload = canonicalJson(data);
  return { ...row, payload, checksum: sha256Hex(payload) };
}

function receiptChecksum(commit: LedgerRow): string {
  return sha256Hex(canonicalJson([commit.revision, commit.payload]));
}

/** Seal a complete monthly revision against its effective predecessor and reference offset. */
export function prepareMonthlyProposal(logical: readonly LedgerRow[], pending: readonly LedgerRow[]): LedgerRow[] {
  const head = logical.findLast((row) => row.type === "COMMIT");
  const meta = pending[0];
  const commit = pending.at(-1);
  demand(meta?.type === "META" && commit?.type === "COMMIT", "A monthly proposal is incomplete.");
  const inner = objectOf(meta.payload);
  demand(logicalSchema(inner["schema"]), "A monthly proposal uses an invalid format.");
  const header = withPayload(meta, {
    schema: MONTHLY_ORDERED_SCHEMA,
    funds: [],
    inner,
    parentRevision: head?.revision ?? "",
    parentChecksum: head?.checksum ?? null,
    offset: logical.length,
    receiptChecksum: receiptChecksum(commit),
  });
  demand(header.payload.length <= 50_000, "A monthly proposal exceeds the safe cell size.");
  const block = [header, ...pending.slice(1, -1)];
  return [...block, { ...commit, checksum: recordsChecksum(block) }];
}

interface Predecessor {
  readonly checksum: string | null;
  readonly offset: number;
}

function sealedBlock(
  rows: readonly LedgerRow[],
  commit: LedgerRow,
  start: number,
  index: number,
  offset: number,
): readonly LedgerRow[] {
  demand(start >= offset && start < index, "A monthly revision overlaps an earlier commit.");
  const block = rows.slice(start, index);
  demand(
    commit.revision !== "" &&
      block.every((row) => row.revision === commit.revision && row.checksum === sha256Hex(row.payload)) &&
      block.slice(1).every((row) => row.type === "SNAPSHOT" || row.type === "TIMELINE" || row.type === "SOURCE") &&
      block.some((row) => row.type === "TIMELINE") &&
      commit.checksum === recordsChecksum(block),
    "A monthly revision failed its seal.",
  );
  return block;
}

/** Keep the elected monthly blocks at their original logical offsets, followed by any dated log. */
export function projectMonthlyRows(rows: readonly LedgerRow[]): readonly LedgerRow[] {
  const projected: LedgerRow[] = [];
  const predecessors = new Map<string, Predecessor>([["", { checksum: null, offset: 0 }]]);
  let current = "";
  let offset = 0;
  let ordered = false;
  let dated = false;
  for (const [index, commit] of rows.entries()) {
    if (commit.type !== "COMMIT") continue;
    const { count } = commitOf(commit.payload);
    const start = index - count;
    const meta = rows[start];
    const header = meta?.type === "META" ? objectOf(meta.payload) : null;
    const schema = header?.["schema"];
    if (schema !== MONTHLY_ORDERED_SCHEMA) {
      if (ordered && logicalSchema(schema)) {
        // An earlier client can have already passed preflight when the first ordered write is elected.
        // Its complete append has no ordered predecessor and cannot change the upgraded ledger.
        sealedBlock(rows, commit, start, index, offset);
        offset = index + 1;
        continue;
      }
      dated ||= isDenseSchema(schema);
      projected.push(...rows.slice(offset, index + 1));
      if (!dated) {
        current = commit.revision;
        predecessors.set(current, { checksum: commit.checksum, offset: projected.length });
      }
    } else {
      demand(meta !== undefined && header !== null, "A monthly proposal has no header.");
      const block = sealedBlock(rows, commit, start, index, offset);
      const { inner, parentRevision, parentChecksum, receiptChecksum: sealedReceipt, offset: referenceOffset } = header;
      demand(sealedReceipt === receiptChecksum(commit), "A monthly proposal receipt failed its seal.");
      demand(
        typeof inner === "object" && inner !== null && "schema" in inner && logicalSchema(inner.schema),
        "A monthly proposal contains an invalid ledger header.",
      );
      const parent = typeof parentRevision === "string" ? predecessors.get(parentRevision) : undefined;
      demand(
        parent !== undefined &&
          parent.checksum === parentChecksum &&
          typeof referenceOffset === "number" &&
          Number.isSafeInteger(referenceOffset) &&
          referenceOffset >= parent.offset,
        "A monthly proposal has an invalid predecessor.",
      );
      if (!dated && parentRevision === current) {
        const gap = rows.slice(offset, start);
        demand(
          projected.length + gap.length === referenceOffset && !predecessors.has(commit.revision),
          "A monthly proposal has an invalid revision or reference offset.",
        );
        const logical = [withPayload(meta, inner), ...block.slice(1)];
        projected.push(...gap, ...logical, { ...commit, checksum: recordsChecksum(logical) });
        current = commit.revision;
        predecessors.set(current, { checksum: projected.at(-1)?.checksum ?? null, offset: projected.length });
      }
      ordered = true;
    }
    offset = index + 1;
  }
  projected.push(...rows.slice(offset));
  return projected;
}
