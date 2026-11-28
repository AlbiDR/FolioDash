import type { SourceRecord } from "../../applications/import/statement-source";
import type { CommandReceipt } from "../../applications/ledger/ledger-service";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";
import {
  EMPTY_LEDGER,
  type Fund,
  type LedgerState,
  type Snapshot,
  isWellFormedFund,
  isWellFormedSnapshot,
  validateLedger,
} from "../../core/portfolio/ledger";
import type { IsoDate } from "../../core/values/iso-date";
import {
  DamagedLedger,
  checkedSources,
  commitOf,
  decodeRows,
  decodeSourceHistory,
  recordsChecksum,
} from "./row-ledger-decode";
import { DENSE_APPEND_SCHEMA, type LedgerRow } from "./row-ledger-record";

interface DenseHead {
  readonly state: LedgerState;
  readonly rowCount: number;
  readonly checksum: string | null;
  readonly receipts: ReadonlyMap<string, CommandReceipt>;
}

export interface DenseHistory extends DenseHead {
  readonly sources: readonly SourceRecord[];
  readonly ignoredTrailingRows: number;
}

const EMPTY: DenseHead = { state: EMPTY_LEDGER, rowCount: 0, checksum: null, receipts: new Map() };
const MAX_CELL = 45_000;
const SOURCE_PIECE = 20_000;

function demand(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DamagedLedger(message);
}

function checkedRow(revision: string, type: LedgerRow["type"], data: unknown): LedgerRow {
  const payload = canonicalJson(data);
  demand(payload.length <= MAX_CELL, "A dense ledger record exceeds the safe cell size.");
  return { revision, type, payload, checksum: sha256Hex(payload) };
}

function preservesPrefix<T>(earlier: readonly T[], next: readonly T[]): boolean {
  return (
    earlier.length <= next.length &&
    earlier.every((item, index) => item === next[index] || canonicalJson(item) === canonicalJson(next[index]))
  );
}

/**
 * Prepares a single immutable append against a checked head. The caller must publish the rows under
 * an atomic predecessor claim. This codec is exercised with synthetic data while dense writes are gated.
 */
export function prepareDenseAppend(
  previous: DenseHead | null,
  next: LedgerState,
  receipt: CommandReceipt,
  source?: SourceRecord,
): { readonly head: DenseHead; readonly rows: readonly LedgerRow[] } {
  const base = previous ?? EMPTY;
  demand(next.revision.length > 0 && receipt.revision === next.revision, "Invalid dense revision.");
  demand(
    receipt.commandId.length > 0 && !base.receipts.has(receipt.commandId),
    "A dense command was already recorded.",
  );
  demand(
    ![...base.receipts.values()].some((item) => item.revision === next.revision),
    "A dense revision already exists.",
  );
  demand(
    next.snapshots.length === base.state.snapshots.length + 1 &&
      preservesPrefix(base.state.snapshots, next.snapshots) &&
      preservesPrefix(base.state.funds, next.funds),
    "Dense publication may append only one observation and its new funds.",
  );
  demand(validateLedger(next, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  const snapshot = next.snapshots.at(-1);
  demand(snapshot !== undefined, "The dense observation is missing.");
  demand(
    source === undefined || (source.date === snapshot.date && source.commandId === receipt.commandId),
    "The source and receipt do not belong to the appended observation.",
  );

  const identity = sha256Hex(canonicalJson(receipt));
  const header = checkedRow(next.revision, "META", {
    schema: DENSE_APPEND_SCHEMA,
    funds: next.funds.slice(base.state.funds.length),
    parent: base.checksum,
    identity,
  });
  const observation = checkedRow(next.revision, "SNAPSHOT", snapshot);
  const timeline = checkedRow(next.revision, "TIMELINE", [[base.rowCount + 1, observation.checksum]]);
  const payload = [header, observation, timeline, ...sourceRows(next.revision, source)];
  const commit = {
    ...checkedRow(next.revision, "COMMIT", {
      count: payload.length,
      commandId: receipt.commandId,
      requestHash: receipt.requestHash,
    }),
    checksum: recordsChecksum(payload),
  };
  const rows = [...payload, commit];
  const receipts = new Map(base.receipts);
  receipts.set(receipt.commandId, receipt);
  return { rows, head: { state: next, rowCount: base.rowCount + rows.length, checksum: commit.checksum, receipts } };
}

function sourceRows(revision: string, source: SourceRecord | undefined): LedgerRow[] {
  if (source === undefined) return [];
  const text = canonicalJson(source);
  const count = Math.ceil(text.length / SOURCE_PIECE);
  return Array.from({ length: count }, (_, k) =>
    checkedRow(revision, "SOURCE", { k, n: count, d: text.slice(k * SOURCE_PIECE, (k + 1) * SOURCE_PIECE) }),
  );
}

function parsedObject(payload: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(payload) as unknown;
  } catch {
    throw new DamagedLedger("A dense record is not JSON.");
  }
  demand(typeof value === "object" && value !== null && !Array.isArray(value), "A dense record has an invalid shape.");
  return value as Record<string, unknown>;
}

function denseRevision(
  rows: readonly LedgerRow[],
  commit: LedgerRow,
  index: number,
  previousEnd: number,
  parent: string | null,
): {
  readonly funds: readonly Fund[];
  readonly snapshot: Snapshot;
  readonly receipt: CommandReceipt;
  readonly hasSource: boolean;
} {
  const { count, commandId, requestHash } = commitOf(commit.payload);
  const start = index - count;
  demand(start >= previousEnd && count >= 3 && commandId.length > 0, "Invalid dense commit boundary.");
  const payload = rows.slice(start, index);
  demand(
    payload.every(
      (row) =>
        row.revision === commit.revision && row.payload.length <= MAX_CELL && row.checksum === sha256Hex(row.payload),
    ),
    "A dense revision failed record verification.",
  );
  demand(recordsChecksum(payload) === commit.checksum, "A dense commit failed verification.");
  const [header, observation, timeline, ...sources] = payload;
  demand(
    header?.type === "META" &&
      observation?.type === "SNAPSHOT" &&
      timeline?.type === "TIMELINE" &&
      sources.every((row) => row.type === "SOURCE"),
    "A dense revision has an invalid shape.",
  );
  const meta = parsedObject(header.payload);
  const receipt = { commandId, requestHash, revision: commit.revision };
  demand(
    meta["schema"] === DENSE_APPEND_SCHEMA &&
      meta["parent"] === parent &&
      meta["identity"] === sha256Hex(canonicalJson(receipt)),
    "A dense revision has an invalid parent or receipt.",
  );
  const funds = meta["funds"];
  demand(Array.isArray(funds) && funds.every(isWellFormedFund), "Invalid dense fund list.");
  demand(timeline.payload === canonicalJson([[start + 1, observation.checksum]]), "Invalid dense timeline reference.");
  const snapshot = parsedObject(observation.payload);
  demand(isWellFormedSnapshot(snapshot), "Invalid dense observation.");
  return { funds: funds as Fund[], snapshot: snapshot as unknown as Snapshot, receipt, hasSource: sources.length > 0 };
}

function legacyPrefix(rows: readonly LedgerRow[]): DenseHistory {
  const receipts = new Map<string, CommandReceipt>();
  let checksum: string | null = null;
  let end = 0;
  for (const [index, row] of rows.entries()) {
    if (row.type !== "COMMIT") continue;
    const { count, commandId, requestHash } = commitOf(row.payload);
    const header = rows[index - count];
    if (header?.type === "META" && parsedObject(header.payload)["schema"] === DENSE_APPEND_SCHEMA) break;
    demand(!receipts.has(commandId), "A legacy command was recorded more than once.");
    receipts.set(commandId, { commandId, requestHash, revision: row.revision });
    checksum = row.checksum;
    end = index + 1;
  }
  const prefix = rows.slice(0, end);
  const legacy = decodeRows(prefix);
  return {
    state: legacy.state,
    rowCount: end,
    checksum,
    receipts,
    sources: checkedSources(prefix, legacy),
    ignoredTrailingRows: 0,
  };
}

/** Reads a complete committed prefix. Interrupted rows are ignored and cannot become references. */
export function readDenseHistory(rows: readonly LedgerRow[]): DenseHistory {
  const legacy = legacyPrefix(rows);
  const funds = [...legacy.state.funds];
  const snapshots = [...legacy.state.snapshots];
  const sourceReceipts = new Map<IsoDate, string>(legacy.sources.map((source) => [source.date, source.commandId]));
  const receipts = new Map(legacy.receipts);
  const revisions = new Set([...receipts.values()].map((receipt) => receipt.revision));
  let { checksum, rowCount } = legacy;
  let revision = legacy.state.revision;
  for (const [index, row] of rows.entries()) {
    if (index < legacy.rowCount || row.type !== "COMMIT") continue;
    demand(row.revision.length > 0 && !revisions.has(row.revision), "A dense revision identifier was reused.");
    const block = denseRevision(rows, row, index, rowCount, checksum);
    demand(!receipts.has(block.receipt.commandId), "A dense command was recorded more than once.");
    funds.push(...block.funds);
    snapshots.push(block.snapshot);
    if (block.hasSource) sourceReceipts.set(block.snapshot.date, block.receipt.commandId);
    receipts.set(block.receipt.commandId, block.receipt);
    revisions.add(row.revision);
    revision = row.revision;
    checksum = row.checksum;
    rowCount = index + 1;
  }
  const state = { funds, snapshots, revision };
  demand(validateLedger(state, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  const sources = decodeSourceHistory(rows.slice(0, rowCount), "dense-append-proof").sources;
  const dates = new Set(snapshots.map((snapshot) => snapshot.date));
  demand(
    sources.length === sourceReceipts.size &&
      new Set(sources.map((source) => source.date)).size === sources.length &&
      sources.every((source) => dates.has(source.date) && sourceReceipts.get(source.date) === source.commandId),
    "A source does not belong to its dense observation.",
  );
  return { state, rowCount: rows.length, checksum, receipts, sources, ignoredTrailingRows: rows.length - rowCount };
}
