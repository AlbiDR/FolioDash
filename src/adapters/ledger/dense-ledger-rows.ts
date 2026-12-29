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
import { decisionsFor } from "../../core/statements/statement-change";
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
import {
  type DenseHead,
  SOURCE_PIECE,
  checkedRow,
  commitRow,
  demandOneWrite,
  preservesPrefix,
  sourceRows,
} from "./dense-ledger-write";
import { packLedgerCopy, unpackLedgerCopy } from "./compact-ledger-copy";
import { projectMonthlyRows } from "./ordered-monthly-rows";
import {
  DENSE_APPEND_SCHEMA,
  DENSE_ORDERED_SCHEMA,
  DENSE_REVISE_SCHEMA,
  DENSE_REWRITE_SCHEMA,
  type LedgerRow,
  SAFE_CELL_LENGTH,
  isDenseSchema,
} from "./row-ledger-record";

/** What the latest change took back, while that change is still the head of the history. */
export interface TakenBack {
  /** How many observations from the start the change left alone. */
  readonly kept: number;
  /** The observation that was deleted or corrected. */
  readonly snapshot: Snapshot;
  /** It and every one after it, as they stood. */
  readonly snapshots: readonly Snapshot[];
  /** The funds that first appeared in those observations. */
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

/** The receipt the taken-back bank statement was saved under. */
interface SourceOf {
  readonly commandId: string | undefined;
}

/** Whether a change further back had already recalculated the statement taken back. */
interface RecalculatedFirst {
  readonly stale: boolean;
}

const EMPTY: DenseHead = {
  state: EMPTY_LEDGER,
  rowCount: 0,
  checksum: null,
  receipts: new Map(),
};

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
  demandOneWrite(rows, "The device history exceeds the safe size for one recovery write.");
  return rows;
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
  /** Takes back this many observations before adding its own; none for an append. */
  readonly take: number;
  /** Whether the first observation taken back was deleted or corrected, not only recalculated. */
  readonly supersedes: boolean;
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
  if (typeof schema === "number" && Number.isSafeInteger(schema) && schema > DENSE_REWRITE_SCHEMA)
    throw new LedgerUpdateRequired("Update FolioDash to open this history.");
  const parent = meta["parent"];
  demand(
    isDenseSchema(schema) &&
      (parent === null || typeof parent === "string") &&
      meta["identity"] === sha256Hex(canonicalJson(receipt)),
    "A dense revision has an invalid parent or receipt.",
  );
  const rewrite = schema === DENSE_REWRITE_SCHEMA;
  const revise = rewrite || schema === DENSE_REVISE_SCHEMA;
  const ordered = schema === DENSE_ORDERED_SCHEMA || revise;
  const take = rewrite ? meta["take"] : revise ? 1 : 0;
  const supersedes = rewrite ? meta["supersedes"] : revise;
  demand(
    typeof take === "number" && Number.isSafeInteger(take) && take >= (revise ? 1 : 0),
    "A dense revision takes back an invalid number of observations.",
  );
  demand(typeof supersedes === "boolean", "A dense revision does not say what it replaces.");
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
      take: 0,
      supersedes: false,
      hasSource: false,
      ...predecessor,
    };
  }
  // Only a revision that takes observations back may add none, or more than one.
  const timelineAt = body.findIndex((row) => row.type === "TIMELINE");
  const observations = body.slice(0, Math.max(timelineAt, 0));
  const timeline = body[timelineAt];
  const sources = body.slice(timelineAt + 1);
  demand(
    timeline !== undefined &&
      (rewrite || (revise ? observations.length <= 1 : observations.length === 1)) &&
      observations.every((row) => row.type === "SNAPSHOT") &&
      sources.every((row) => row.type === "SOURCE") &&
      (observations.length > 0 || sources.length === 0),
    "A dense revision has an invalid shape.",
  );
  const funds = meta["funds"];
  demand(Array.isArray(funds) && funds.every(isWellFormedFund), "Invalid dense fund list.");
  demand(Array.isArray(funds) && funds.every(isWellFormedFund), "Invalid dense fund list.");
  demand(
    timeline.payload === canonicalJson(observations.map((row, k) => [referenceStart + k + 1, row.checksum])),
    "Invalid dense timeline reference.",
  );
  demand(observations.length > 0 || funds.length === 0, "A removal cannot declare funds.");
  const snapshots = observations.map((row) => {
    const snapshot = parsedObject(row.payload);
    demand(isWellFormedSnapshot(snapshot), "Invalid dense observation.");
    return snapshot as unknown as Snapshot;
  });
  return {
    funds: funds as Fund[],
    snapshots,
    receipt,
    restore: false,
    take,
    supersedes,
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
  let latest:
    (Omit<TakenBack, "source" | "replaced"> & Pick<TakenBack, "replaced"> & SourceOf & RecalculatedFirst) | null = null;
  const dropped = new Set<string>();
  /** Statements appended again by a change further back: their bank statements' decisions are read from them. */
  const recalculated = new Set<IsoDate>();
  const drop = (date: IsoDate): string | undefined => {
    const commandId = sourceReceipts.get(date);
    if (commandId !== undefined) dropped.add(`${date} ${commandId}`);
    sourceReceipts.delete(date);
    return commandId;
  };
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
    if (block.take > 0) {
      const kept = snapshots.length - block.take;
      demand(kept >= 0, "A revision has no observation to take back.");
      const removed = snapshots.splice(kept);
      const [first] = removed;
      demand(first !== undefined, "A revision has no observation to take back.");
      const added = new Set(block.snapshots.map((snapshot) => snapshot.date));
      demand(
        block.supersedes || removed.every((snapshot) => added.has(snapshot.date)),
        "A revision lost an observation it did not replace.",
      );
      // A recalculated observation keeps its bank statement; a deleted or corrected one does not.
      const commandId = block.supersedes ? drop(first.date) : undefined;
      for (const snapshot of removed) if (!added.has(snapshot.date)) drop(snapshot.date);
      const before = funds.filter((fund) => fund.firstDate < first.date);
      const gone = funds.splice(0, funds.length, ...before).filter((fund) => fund.firstDate >= first.date);
      const stale = recalculated.has(first.date);
      for (const snapshot of block.snapshots) recalculated.add(snapshot.date);
      const replaced = block.snapshots.length === block.take;
      if (block.supersedes)
        latest = {
          kept,
          snapshot: first,
          snapshots: removed,
          funds: gone,
          replaced,
          commandId,
          stale,
        };
    }
    funds.push(...block.funds);
    demand(
      !block.restore || (funds.length === block.funds.length && snapshots.length === 0),
      "A recovery would replace existing history.",
    );
    snapshots.push(...block.snapshots);
    const observation = block.snapshots[0];
    if (block.hasSource && observation !== undefined) {
      sourceReceipts.set(observation.date, block.receipt.commandId);
      recalculated.delete(observation.date);
    }
    receipts.set(block.receipt.commandId, block.receipt);
    revisions.add(row.revision);
    revision = row.revision;
    checksum = row.checksum;
    predecessors.set(row.revision, checksum);
  }
  const state = { funds, snapshots, revision };
  demand(validateLedger(state, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  const stored = decodeSourceHistory(accepted, "checked-dense-revisions").sources;
  // By date: one put back is stored after the later ones it belongs before.
  const sources = stored
    .filter((source) => !dropped.has(`${source.date} ${source.commandId}`))
    .sort((one, other) => one.date.localeCompare(other.date))
    .map((source) => {
      const snapshot = recalculated.has(source.date) ? snapshots.find((item) => item.date === source.date) : undefined;
      return snapshot === undefined ? source : { ...source, commands: decisionsFor(snapshot, source.commands) };
    });
  const dates = new Set(snapshots.map((snapshot) => snapshot.date));
  demand(
    sources.length === sourceReceipts.size &&
      new Set(sources.map((source) => source.date)).size === sources.length &&
      sources.every((source) => dates.has(source.date) && sourceReceipts.get(source.date) === source.commandId),
    "A source does not belong to its dense observation.",
  );
  let takenBack: TakenBack | null = null;
  if (latest !== null) {
    const { commandId, stale, ...rest } = latest;
    const kept = stored.find((item) => item.date === rest.snapshot.date && item.commandId === commandId);
    // Put back, the statement must come with the decisions that describe it now, not the ones first written.
    const source = stale && kept ? { ...kept, commands: decisionsFor(rest.snapshot, kept.commands) } : kept;
    takenBack = source === undefined ? rest : { ...rest, source };
  }
  const ignoredTrailingRows = rows.length - rowCount;
  return { state, takenBack, rowCount: rows.length, checksum, receipts, sources, ignoredTrailingRows };
}
