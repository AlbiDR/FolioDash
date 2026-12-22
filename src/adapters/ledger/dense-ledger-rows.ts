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
  withoutLatestStatement,
} from "../../core/portfolio/ledger";
import type { IsoDate } from "../../core/values/iso-date";
import {
  DamagedLedger,
  LedgerUpdateRequired,
  checkedSources,
  commitOf,
  decodeRows,
  decodeSourceHistory,
  demand,
  recordsChecksum,
  storedObject,
} from "./row-ledger-decode";
import { packLedgerCopy, unpackLedgerCopy } from "./compact-ledger-copy";
import { projectMonthlyRows } from "./ordered-monthly-rows";
import {
  DENSE_APPEND_SCHEMA,
  DENSE_ORDERED_SCHEMA,
  DENSE_REVISE_SCHEMA,
  type LedgerRow,
  SAFE_CELL_LENGTH,
  isDenseSchema,
} from "./row-ledger-record";

interface DenseHead {
  readonly state: LedgerState;
  readonly rowCount: number;
  readonly checksum: string | null;
  readonly receipts: ReadonlyMap<string, CommandReceipt>;
}

/** What the latest change took back, while that change is still the head of the history. */
export interface TakenBack {
  readonly snapshot: Snapshot;
  /** The funds that first appeared in that observation. */
  readonly funds: readonly Fund[];
  readonly source?: SourceRecord;
  /** Whether another observation was appended in its place. */
  readonly replaced: boolean;
}

export interface DenseHistory extends DenseHead {
  readonly takenBack: TakenBack | null;
  readonly sources: readonly SourceRecord[];
  readonly ignoredTrailingRows: number;
}

const EMPTY: DenseHead = { state: EMPTY_LEDGER, rowCount: 0, checksum: null, receipts: new Map() };
const MAX_RESTORE_BYTES = 1_750_000;
const SOURCE_PIECE = 20_000;

function checkedRow(revision: string, type: LedgerRow["type"], data: unknown): LedgerRow {
  const payload = canonicalJson(data);
  demand(payload.length <= SAFE_CELL_LENGTH, "A dense ledger record exceeds the safe cell size.");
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

/**
 * Prepares a revision that takes back the latest observation and, for a replacement, appends one in its place. The
 * rows of the observation taken back stay in the log, so it can be put back. It binds to its predecessor exactly as an
 * ordered append does.
 */
export function prepareDenseRevise(
  previous: DenseHead,
  next: LedgerState,
  receipt: CommandReceipt,
  source?: SourceRecord,
): readonly LedgerRow[] {
  demand(next.revision.length > 0 && receipt.revision === next.revision, "Invalid dense revision.");
  demand(
    receipt.commandId.length > 0 && !previous.receipts.has(receipt.commandId),
    "A dense command was already recorded.",
  );
  demand(previous.state.snapshots.length > 0, "There is no observation to take back.");
  const base = withoutLatestStatement(previous.state);
  const added = next.snapshots.length - base.snapshots.length;
  demand(
    (added === 0 || added === 1) &&
      preservesPrefix(base.snapshots, next.snapshots) &&
      preservesPrefix(base.funds, next.funds),
    "A dense revision may change only the latest observation and its funds.",
  );
  demand(validateLedger(next, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  const snapshot = added === 1 ? next.snapshots.at(-1) : undefined;
  demand(
    source === undefined || (source.date === snapshot?.date && source.commandId === receipt.commandId),
    "The source and receipt do not belong to the revised observation.",
  );
  const header = checkedRow(next.revision, "META", {
    schema: DENSE_REVISE_SCHEMA,
    funds: next.funds.slice(base.funds.length),
    parent: previous.checksum,
    parentRevision: previous.state.revision,
    identity: sha256Hex(canonicalJson(receipt)),
  });
  const observations = snapshot === undefined ? [] : [checkedRow(next.revision, "SNAPSHOT", snapshot)];
  const timeline = checkedRow(
    next.revision,
    "TIMELINE",
    observations.map((row) => [1, row.checksum]),
  );
  const payload = [header, ...observations, timeline, ...sourceRows(next.revision, source)];
  return [...payload, commitRow(receipt, payload)];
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

const parsedObject = (payload: string): Record<string, unknown> =>
  storedObject(payload, "A dense record has an invalid shape.", "A dense record is not JSON.");

function denseRevision(
  rows: readonly LedgerRow[],
  commit: LedgerRow,
  index: number,
  previousEnd: number,
): {
  readonly funds: readonly Fund[];
  readonly snapshots: readonly Snapshot[];
  readonly restore: boolean;
  /** Takes back the latest observation before adding its own, if it has one. */
  readonly revise: boolean;
  readonly receipt: CommandReceipt;
  readonly hasSource: boolean;
  readonly parent: string | null;
  readonly parentRevision: string;
  readonly ordered: boolean;
  readonly start: number;
} {
  const { count, commandId, requestHash } = commitOf(commit.payload);
  const start = index - count;
  demand(start >= previousEnd && count >= 2 && commandId.length > 0, "Invalid dense commit boundary.");
  const payload = rows.slice(start, index);
  demand(
    payload.every(
      (row) =>
        row.revision === commit.revision &&
        row.payload.length <= SAFE_CELL_LENGTH &&
        row.checksum === sha256Hex(row.payload),
    ),
    "A dense revision failed record verification.",
  );
  demand(recordsChecksum(payload) === commit.checksum, "A dense commit failed verification.");
  const [header, ...body] = payload;
  demand(header?.type === "META", "A dense revision has no header.");
  const meta = parsedObject(header.payload);
  const receipt = { commandId, requestHash, revision: commit.revision };
  const schema = meta["schema"];
  if (typeof schema === "number" && Number.isSafeInteger(schema) && schema > DENSE_REVISE_SCHEMA)
    throw new LedgerUpdateRequired("Update FolioDash to open this history.");
  const parent = meta["parent"];
  demand(
    isDenseSchema(schema) &&
      (parent === null || typeof parent === "string") &&
      meta["identity"] === sha256Hex(canonicalJson(receipt)),
    "A dense revision has an invalid parent or receipt.",
  );
  const revise = schema === DENSE_REVISE_SCHEMA;
  const ordered = schema === DENSE_ORDERED_SCHEMA || revise;
  demand(revise || count >= 3, "Invalid dense commit boundary.");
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
    demand(!revise, "A revision cannot also be a recovery.");
    demand(Array.isArray(meta["funds"]) && meta["funds"].length === 0, "A restore header cannot declare extra funds.");
    const checked = readRestoredCopy(body, commit.revision, referenceStart);
    return {
      funds: checked.funds,
      snapshots: checked.snapshots,
      receipt,
      restore: true,
      revise: false,
      hasSource: false,
      ...predecessor,
    };
  }
  // A removal carries no observation: its empty timeline says so.
  const removal = revise && body[0]?.type === "TIMELINE";
  const observation = removal ? undefined : body[0];
  const timeline = body[removal ? 0 : 1];
  const sources = body.slice(removal ? 1 : 2);
  demand(
    (removal ? sources.length === 0 : observation?.type === "SNAPSHOT") &&
      timeline?.type === "TIMELINE" &&
      sources.every((row) => row.type === "SOURCE"),
    "A dense revision has an invalid shape.",
  );
  const funds = meta["funds"];
  demand(Array.isArray(funds) && funds.every(isWellFormedFund), "Invalid dense fund list.");
  demand(
    timeline.payload === canonicalJson(observation === undefined ? [] : [[referenceStart + 1, observation.checksum]]),
    "Invalid dense timeline reference.",
  );
  if (observation === undefined) {
    demand(funds.length === 0, "A removal cannot declare funds.");
    return { funds: [], snapshots: [], receipt, restore: false, revise, hasSource: false, ...predecessor };
  }
  const snapshot = parsedObject(observation.payload);
  demand(isWellFormedSnapshot(snapshot), "Invalid dense observation.");
  return {
    funds: funds as Fund[],
    snapshots: [snapshot as unknown as Snapshot],
    receipt,
    restore: false,
    revise,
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
    takenBack: null,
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
export function readDenseHistory(physical: readonly LedgerRow[]): DenseHistory {
  const rows = projectMonthlyRows(physical);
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
  let latest: (Omit<TakenBack, "source"> & { readonly commandId: string | undefined }) | null = null;
  const dropped = new Set<string>();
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
    latest = null;
    if (block.revise) {
      const removed = snapshots.pop();
      demand(removed !== undefined, "A revision has no observation to take back.");
      const commandId = sourceReceipts.get(removed.date);
      if (commandId !== undefined) dropped.add(`${removed.date} ${commandId}`);
      sourceReceipts.delete(removed.date);
      const kept = funds.filter((fund) => fund.firstDate < removed.date);
      const gone = funds.splice(0, funds.length, ...kept).filter((fund) => fund.firstDate >= removed.date);
      latest = { snapshot: removed, funds: gone, replaced: block.snapshots.length > 0, commandId };
    }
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
  const stored = decodeSourceHistory(accepted, "checked-dense-revisions").sources;
  const sources = stored.filter((source) => !dropped.has(`${source.date} ${source.commandId}`));
  const dates = new Set(snapshots.map((snapshot) => snapshot.date));
  demand(
    sources.length === sourceReceipts.size &&
      new Set(sources.map((source) => source.date)).size === sources.length &&
      sources.every((source) => dates.has(source.date) && sourceReceipts.get(source.date) === source.commandId),
    "A source does not belong to its dense observation.",
  );
  let takenBack: TakenBack | null = null;
  if (latest !== null) {
    const { commandId, ...rest } = latest;
    const source = stored.find((item) => item.date === rest.snapshot.date && item.commandId === commandId);
    takenBack = source === undefined ? rest : { ...rest, source };
  }
  const ignoredTrailingRows = rows.length - rowCount;
  return { state, takenBack, rowCount: rows.length, checksum, receipts, sources, ignoredTrailingRows };
}
