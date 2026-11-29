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
  LedgerUpdateRequired,
  checkedSources,
  commitOf,
  decodeRows,
  decodeSourceHistory,
  recordsChecksum,
} from "./row-ledger-decode";
import { packLedgerCopy, unpackLedgerCopy } from "./compact-ledger-copy";
import { DENSE_APPEND_SCHEMA, DENSE_ORDERED_SCHEMA, type LedgerRow, isDenseSchema } from "./row-ledger-record";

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
const MAX_RESTORE_BYTES = 1_750_000;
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
 * Prepares a complete dated revision. Ordered proposals bind to their predecessor and use block-relative references.
 */
export function prepareDenseAppend(
  previous: DenseHead | null,
  next: LedgerState,
  receipt: CommandReceipt,
  source?: SourceRecord,
  schema: typeof DENSE_APPEND_SCHEMA | typeof DENSE_ORDERED_SCHEMA = DENSE_APPEND_SCHEMA,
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
    schema,
    funds: next.funds.slice(base.state.funds.length),
    parent: base.checksum,
    ...(schema === DENSE_ORDERED_SCHEMA ? { parentRevision: base.state.revision } : {}),
    identity,
  });
  const observation = checkedRow(next.revision, "SNAPSHOT", snapshot);
  const start = schema === DENSE_ORDERED_SCHEMA ? 0 : base.rowCount;
  const timeline = checkedRow(next.revision, "TIMELINE", [[start + 1, observation.checksum]]);
  const payload = [header, observation, timeline, ...sourceRows(next.revision, source)];
  const commit = commitRow(receipt, payload);
  const rows = [...payload, commit];
  const receipts = new Map(base.receipts);
  receipts.set(receipt.commandId, receipt);
  return { rows, head: { state: next, rowCount: base.rowCount + rows.length, checksum: commit.checksum, receipts } };
}

function commitRow(receipt: CommandReceipt, payload: readonly LedgerRow[]): LedgerRow {
  return {
    ...checkedRow(receipt.revision, "COMMIT", {
      count: payload.length,
      commandId: receipt.commandId,
      requestHash: receipt.requestHash,
    }),
    checksum: recordsChecksum(payload),
  };
}

/** A device restore publishes one complete figures-only revision under an empty predecessor. */
export function prepareDenseRestore(
  previous: DenseHead,
  next: LedgerState,
  receipt: CommandReceipt,
  schema: typeof DENSE_APPEND_SCHEMA | typeof DENSE_ORDERED_SCHEMA = DENSE_APPEND_SCHEMA,
): readonly LedgerRow[] {
  demand(
    previous.state.snapshots.length === 0 && previous.state.funds.length === 0,
    "The destination already holds history.",
  );
  demand(
    next.revision.length > 0 && next.revision === receipt.revision && !previous.receipts.has(receipt.commandId),
    "Invalid dense recovery receipt.",
  );
  demand(next.snapshots.length > 0 && validateLedger(next, "valuation-date").length === 0, "Invalid device history.");
  const text = canonicalJson(packLedgerCopy(next));
  const header = checkedRow(next.revision, "META", {
    schema,
    funds: [],
    parent: previous.checksum,
    ...(schema === DENSE_ORDERED_SCHEMA ? { parentRevision: previous.state.revision } : {}),
    identity: sha256Hex(canonicalJson(receipt)),
    restore: true,
  });
  const payload = [header];
  for (let offset = 0; offset < text.length; offset += SOURCE_PIECE) {
    payload.push(checkedRow(next.revision, "SNAPSHOT", { d: text.slice(offset, offset + SOURCE_PIECE) }));
  }
  const start = schema === DENSE_ORDERED_SCHEMA ? 0 : previous.rowCount;
  const links = payload.slice(1).map((row, index) => [start + index + 1, row.checksum]);
  payload.push(checkedRow(next.revision, "TIMELINE", links));
  const rows = [...payload, commitRow(receipt, payload)];
  const encoder = new TextEncoder();
  const bytes = rows.reduce((total, row) => total + encoder.encode(JSON.stringify(row)).length + 192, 0);
  demand(bytes <= MAX_RESTORE_BYTES, "The device history exceeds the safe size for one recovery write.");
  return rows;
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
): {
  readonly funds: readonly Fund[];
  readonly snapshots: readonly Snapshot[];
  readonly restore: boolean;
  readonly receipt: CommandReceipt;
  readonly hasSource: boolean;
  readonly parent: string | null;
  readonly parentRevision: string;
  readonly ordered: boolean;
  readonly start: number;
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
  const [header, ...body] = payload;
  demand(header?.type === "META", "A dense revision has no header.");
  const meta = parsedObject(header.payload);
  const receipt = { commandId, requestHash, revision: commit.revision };
  const schema = meta["schema"];
  if (typeof schema === "number" && Number.isSafeInteger(schema) && schema > DENSE_ORDERED_SCHEMA)
    throw new LedgerUpdateRequired("Update FolioDash to open this history.");
  const parent = meta["parent"];
  demand(
    isDenseSchema(schema) &&
      (parent === null || typeof parent === "string") &&
      meta["identity"] === sha256Hex(canonicalJson(receipt)),
    "A dense revision has an invalid parent or receipt.",
  );
  const ordered = schema === DENSE_ORDERED_SCHEMA;
  const parentRevision = meta["parentRevision"];
  demand(!ordered || typeof parentRevision === "string", "An ordered proposal has no predecessor revision.");
  const predecessor = {
    parent,
    parentRevision: typeof parentRevision === "string" ? parentRevision : "",
    ordered,
    start,
  };
  const referenceStart = ordered ? 0 : start;
  if (meta["restore"] === true) {
    demand(Array.isArray(meta["funds"]) && meta["funds"].length === 0, "A restore header cannot declare extra funds.");
    const checked = readRestoredCopy(body, commit.revision, referenceStart);
    return {
      funds: checked.funds,
      snapshots: checked.snapshots,
      receipt,
      restore: true,
      hasSource: false,
      ...predecessor,
    };
  }
  const [observation, timeline, ...sources] = body;
  demand(
    observation?.type === "SNAPSHOT" && timeline?.type === "TIMELINE" && sources.every((row) => row.type === "SOURCE"),
    "A dense revision has an invalid shape.",
  );
  const funds = meta["funds"];
  demand(Array.isArray(funds) && funds.every(isWellFormedFund), "Invalid dense fund list.");
  demand(
    timeline.payload === canonicalJson([[referenceStart + 1, observation.checksum]]),
    "Invalid dense timeline reference.",
  );
  const snapshot = parsedObject(observation.payload);
  demand(isWellFormedSnapshot(snapshot), "Invalid dense observation.");
  return {
    funds: funds as Fund[],
    snapshots: [snapshot as unknown as Snapshot],
    receipt,
    restore: false,
    hasSource: sources.length > 0,
    ...predecessor,
  };
}

function readRestoredCopy(rows: readonly LedgerRow[], revision: string, start: number): LedgerState {
  const snapshots = rows.slice(0, -1);
  const timeline = rows.at(-1);
  demand(
    timeline?.type === "TIMELINE" &&
      timeline.payload === canonicalJson(snapshots.map((row, index) => [start + index + 1, row.checksum])),
    "Invalid restored history timeline.",
  );
  const pieces = snapshots.map((row) => {
    const piece = parsedObject(row.payload)["d"];
    demand(row.type === "SNAPSHOT" && typeof piece === "string", "Invalid device history piece.");
    return piece;
  });
  const checked = unpackLedgerCopy(parsedObject(pieces.join("")), "valuation-date");
  demand(
    checked !== null && checked.revision === revision && checked.snapshots.length > 0,
    "Invalid restored history.",
  );
  return checked;
}

/** An ordered proposal is published with one Sheets append and elected when read back. */
export function isOrderedDenseProposal(rows: readonly LedgerRow[]): boolean {
  const header = rows[0];
  return header?.type === "META" && parsedObject(header.payload)["schema"] === DENSE_ORDERED_SCHEMA;
}

/** Identify an upgraded log without trusting the payload until the checked decoder has run. */
export function containsDenseRevision(rows: readonly LedgerRow[]): boolean {
  for (let index = rows.length - 1; index >= 0; index--) {
    const commit = rows[index];
    if (commit?.type !== "COMMIT") continue;
    try {
      const header = rows[index - commitOf(commit.payload).count];
      if (header?.type === "META" && isDenseSchema(parsedObject(header.payload)["schema"])) return true;
    } catch (error) {
      if (!(error instanceof DamagedLedger)) throw error;
    }
  }
  return false;
}

function legacyPrefix(
  rows: readonly LedgerRow[],
): DenseHistory & { readonly predecessors: Map<string, string | null> } {
  const predecessors = new Map<string, string | null>([["", null]]);
  const receipts = new Map<string, CommandReceipt>();
  let checksum: string | null = null;
  let end = 0;
  for (const [index, row] of rows.entries()) {
    if (row.type !== "COMMIT") continue;
    const { count, commandId, requestHash } = commitOf(row.payload);
    const header = rows[index - count];
    if (header?.type === "META" && isDenseSchema(parsedObject(header.payload)["schema"])) break;
    demand(!receipts.has(commandId), "A legacy command was recorded more than once.");
    receipts.set(commandId, { commandId, requestHash, revision: row.revision });
    checksum = row.checksum;
    predecessors.set(row.revision, checksum);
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
    predecessors,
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
  const { predecessors } = legacy;
  const accepted = rows.slice(0, legacy.rowCount);
  let { checksum, rowCount } = legacy;
  let revision = legacy.state.revision;
  let ordered = false;
  for (const [index, row] of rows.entries()) {
    if (index < legacy.rowCount || row.type !== "COMMIT") continue;
    const block = denseRevision(rows, row, index, rowCount);
    rowCount = index + 1;
    demand(!ordered || block.ordered, "The ledger was changed by an older version after its format was upgraded.");
    ordered ||= block.ordered;
    if (block.parent !== checksum || (block.ordered && block.parentRevision !== revision)) {
      demand(
        block.ordered && predecessors.get(block.parentRevision) === block.parent,
        "A dense revision has an invalid parent or receipt.",
      );
      // Sheets appends in order. This complete proposal lost to an earlier append from the same accepted prefix.
      continue;
    }
    demand(row.revision.length > 0 && !revisions.has(row.revision), "A dense revision identifier was reused.");
    demand(!receipts.has(block.receipt.commandId), "A dense command was recorded more than once.");
    accepted.push(...rows.slice(block.start, rowCount));
    funds.push(...block.funds);
    demand(
      !block.restore || (funds.length === block.funds.length && snapshots.length === 0),
      "A recovery would replace existing history.",
    );
    snapshots.push(...block.snapshots);
    const observation = block.snapshots[0];
    if (block.hasSource && observation !== undefined) sourceReceipts.set(observation.date, block.receipt.commandId);
    receipts.set(block.receipt.commandId, block.receipt);
    revisions.add(row.revision);
    revision = row.revision;
    checksum = row.checksum;
    predecessors.set(row.revision, checksum);
  }
  const state = { funds, snapshots, revision };
  demand(validateLedger(state, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  const sources = decodeSourceHistory(accepted, "checked-dense-revisions").sources;
  const dates = new Set(snapshots.map((snapshot) => snapshot.date));
  demand(
    sources.length === sourceReceipts.size &&
      new Set(sources.map((source) => source.date)).size === sources.length &&
      sources.every((source) => dates.has(source.date) && sourceReceipts.get(source.date) === source.commandId),
    "A source does not belong to its dense observation.",
  );
  return { state, rowCount: rows.length, checksum, receipts, sources, ignoredTrailingRows: rows.length - rowCount };
}
