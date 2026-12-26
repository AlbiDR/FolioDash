import type { SourceRecord } from "../../applications/import/statement-source";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { isFundCommand } from "../../core/statements/import-plan";
import { parseIsoDate } from "../../core/values/iso-date";
import {
  type Fund,
  type LedgerState,
  type Snapshot,
  EMPTY_LEDGER,
  isWellFormedFund,
  isWellFormedSnapshot,
  validateLedger,
} from "../../core/portfolio/ledger";
import { type StoredSheet, parseStoredSheet } from "../../core/statements/raw-sheet";
import { sha256Hex } from "../../core/integrity/sha256";
import type { LedgerRow } from "./row-ledger-record";
import { isDenseSchema, REVISION_SOURCES_SCHEMA, SCHEMA } from "./row-ledger-record";
import { isRecord } from "../../core/values/record";

export type Reference = readonly [index: number, checksum: string];

interface Meta {
  readonly schema: number;
  readonly funds: readonly Fund[];
  readonly recoveryTarget: string | null;
}

export interface CommitPayload {
  readonly count: number;
  readonly commandId: string;
  readonly requestHash: string;
}

export interface Decoded {
  readonly state: LedgerState;
  readonly references: readonly Reference[];
  readonly trailing: number;
  readonly schema: number;
  readonly recoveryTarget: string | null;
}

export class DamagedLedger extends Error {}

export class LedgerUpdateRequired extends Error {}

function damaged(message: string): never {
  throw new DamagedLedger(message);
}

/** Every row module reports a broken invariant as one checked-read error. */
export function demand(condition: unknown, message: string): asserts condition {
  if (!condition) damaged(message);
}

/** A stored payload that must be a JSON object; `invalidJson` names text that is not JSON at all. */
export function storedObject(payload: string, wrongShape: string, invalidJson = wrongShape): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(payload) as unknown;
  } catch {
    return damaged(invalidJson);
  }
  demand(isRecord(value), wrongShape);
  return value;
}

function requireSupportedSchema(schema: number): void {
  if (schema === SCHEMA || schema === REVISION_SOURCES_SCHEMA) return;
  if (Number.isSafeInteger(schema) && schema > REVISION_SOURCES_SCHEMA)
    throw new LedgerUpdateRequired("Update FolioDash to open this history.");
  damaged("The ledger uses an unsupported format version.");
}

function rejectFormatDowngrade(rows: readonly LedgerRow[], end: number, schema: number): void {
  let header: LedgerRow | undefined;
  for (let index = 0; index <= end; index++) {
    const row = rows[index];
    if (row?.type === "META") header = row;
    if (row?.type !== "COMMIT" || header?.revision !== row.revision) continue;
    if (metaOf(header.payload).schema > schema)
      damaged("The ledger was changed by an older version after its format was upgraded. Recovery is required.");
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return damaged("A stored record is not valid JSON.");
  }
}

/** The commit payload is not covered by a checksum, so its shape is checked before anything relies on it. */
export function commitOf(text: string): CommitPayload {
  const value = parseJson(text);
  if (!isRecord(value)) return damaged("A commit record is not in the expected form.");
  const { count, commandId, requestHash } = value;
  if (
    typeof count !== "number" ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    typeof commandId !== "string" ||
    typeof requestHash !== "string"
  ) {
    return damaged("A commit record is not in the expected form.");
  }
  return { count, commandId, requestHash };
}

function metaOf(text: string): Meta {
  const value = parseJson(text);
  if (!isRecord(value) || typeof value["schema"] !== "number" || !Array.isArray(value["funds"])) {
    return damaged("The ledger header is not in the expected form.");
  }
  const recovery = value["recoveryTarget"];
  if (recovery !== undefined && recovery !== null && (typeof recovery !== "string" || recovery.length === 0))
    return damaged("The recovery reference is invalid.");
  return { schema: value["schema"], funds: value["funds"] as Fund[], recoveryTarget: recovery ?? null };
}

function referencesOf(text: string): Reference[] {
  const value = parseJson(text);
  const valid =
    Array.isArray(value) &&
    value.every((entry) => Array.isArray(entry) && entry.length === 2 && typeof entry[1] === "string");
  if (!valid) return damaged("The ledger timeline is not in the expected form.");
  return value as Reference[];
}

/** A list of string pairs has no keys to sort, so the native writer gives the canonical text. */
export function recordsChecksum(rows: readonly { readonly type: string; readonly payload: string }[]): string {
  return sha256Hex(JSON.stringify(rows.map((row) => [row.type, row.payload])));
}

export function decodeRows(rows: readonly LedgerRow[]): Decoded {
  let commitIndex = -1;
  rows.forEach((row, index) => {
    if (row.type !== "COMMIT") return;
    commitOf(row.payload);
    commitIndex = index;
  });
  if (commitIndex < 0)
    return { state: EMPTY_LEDGER, references: [], trailing: rows.length, schema: SCHEMA, recoveryTarget: null };

  const commit = rows[commitIndex];
  if (commit === undefined) return damaged("The commit record is missing.");
  let start = commitIndex - 1;
  while (start >= 0 && rows[start]?.revision === commit.revision) start--;
  const payload = rows.slice(start + 1, commitIndex);

  for (const row of payload) {
    if (row.checksum !== sha256Hex(row.payload)) return damaged("A committed record failed its checksum.");
  }
  const first = payload[0];
  if (first?.type !== "META") return damaged("The committed revision has no header record.");
  if (
    !payload.slice(1).every((row) => row.type === "SNAPSHOT" || row.type === "TIMELINE" || row.type === "SOURCE") ||
    !payload.some((row) => row.type === "TIMELINE")
  ) {
    return damaged("The committed revision has an invalid structure.");
  }
  const commitPayload = commitOf(commit.payload);
  if (commitPayload.count !== payload.length || commit.checksum !== recordsChecksum(payload)) {
    return damaged("The commit record does not match the revision it closes.");
  }

  const meta = metaOf(first.payload);
  requireSupportedSchema(meta.schema);
  // A stale writer may have prepared an append before a format upgrade.
  rejectFormatDowngrade(rows, start, meta.schema);
  const references = payload.filter((row) => row.type === "TIMELINE").flatMap((row) => referencesOf(row.payload));
  const snapshots: Snapshot[] = references.map(([index, checksum]) => {
    const row = rows[index];
    // References point only at earlier snapshot records that were committed.
    if (!Number.isInteger(index) || index < 0 || index >= commitIndex || row?.type !== "SNAPSHOT") {
      return damaged("A snapshot reference is invalid.");
    }
    if (row.checksum !== checksum || sha256Hex(row.payload) !== checksum)
      return damaged("A snapshot record failed its checksum.");
    const snapshot = parseJson(row.payload);
    // The checksum only proves the text was not altered; its shape still has to be a snapshot's before it is read.
    if (!isWellFormedSnapshot(snapshot)) return damaged("A snapshot record is not a snapshot.");
    return snapshot as Snapshot;
  });
  if (!meta.funds.every(isWellFormedFund)) return damaged("The fund list is not a list of funds.");

  const state: LedgerState = { revision: commit.revision, funds: meta.funds, snapshots };
  const issues = validateLedger(state);
  if (issues.length > 0) return damaged("The committed ledger breaks its own rules.");
  return {
    state,
    references,
    trailing: rows.length - commitIndex - 1,
    schema: meta.schema,
    recoveryTarget: meta.recoveryTarget,
  };
}

interface StoredSource {
  readonly source: SourceRecord;
  /** The hash of the whole statement, which only format 2 names a statement by. Computed when first asked for. */
  readonly hash: () => string;
}

function storedSource(source: SourceRecord): StoredSource {
  let hash: string | undefined;
  return { source, hash: () => (hash ??= sha256Hex(canonicalJson(source))) };
}

export function decodeSourceHistory(
  rows: readonly LedgerRow[],
  format?: "checked-dense-revisions",
): {
  readonly sources: SourceRecord[];
  /** Where each whole statement is stored, by its hash. Only a format 2 save asks, so a read never computes it. */
  readonly references: () => ReadonlyMap<string, number>;
} {
  const found: SourceRecord[] = [];
  const byIndex = new Map<number, StoredSource>();
  rows.forEach((commit, commitIndex) => {
    if (commit.type !== "COMMIT") return;
    let start = commitIndex - 1;
    while (start >= 0 && rows[start]?.revision === commit.revision) start--;
    const block = rows.slice(start + 1, commitIndex);
    const header = block[0];
    if (header?.type !== "META") return damaged("A source revision has no ledger header.");
    const meta = metaOf(header.payload);
    const pieces = block.flatMap((row, index) => (row.type === "SOURCE" ? [{ row, index: start + 1 + index }] : []));
    if (pieces.length === 0 && meta.schema === SCHEMA) return;
    // Dense callers have already verified each complete revision with the predecessor and receipt.
    if (!isDenseSchema(meta.schema) || format !== "checked-dense-revisions") {
      for (const row of block) {
        if (row.checksum !== sha256Hex(row.payload)) return damaged("A stored statement failed its checksum.");
      }
      const commitPayload = commitOf(commit.payload);
      if (commitPayload.count !== block.length || commit.checksum !== recordsChecksum(block)) {
        return damaged("A stored statement belongs to a revision that does not match its commit record.");
      }
      requireSupportedSchema(meta.schema);
    }
    // A version 2 revision is a complete source set, including an empty set.
    if (meta.schema === REVISION_SOURCES_SCHEMA) found.length = 0;
    const parsed = pieces.map((piece) => ({ value: parseJson(piece.row.payload), index: piece.index }));
    // A revision can hold several statements, each as consecutive pieces numbered from zero.
    let at = 0;
    while (at < parsed.length) {
      const current = parsed[at];
      if (current === undefined || !isRecord(current.value))
        return damaged("A stored statement is not in the expected form.");
      if ("r" in current.value) {
        if (
          meta.schema !== REVISION_SOURCES_SCHEMA ||
          !Number.isSafeInteger(current.value["r"]) ||
          typeof current.value["h"] !== "string"
        )
          return damaged("A stored statement reference is invalid.");
        const reference = byIndex.get(current.value["r"] as number);
        if (
          reference === undefined ||
          reference.hash() !== current.value["h"] ||
          (current.value["r"] as number) >= current.index
        )
          return damaged("A stored statement reference is invalid.");
        found.push(reference.source);
        at++;
        continue;
      }
      const count = current.value["n"];
      if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || at + count > parsed.length)
        return damaged("A stored statement is missing a piece.");
      const group = parsed.slice(at, at + count);
      if (
        !group.every(
          (piece, index) =>
            isRecord(piece.value) &&
            piece.value["k"] === index &&
            piece.value["n"] === count &&
            typeof piece.value["d"] === "string",
        )
      )
        return damaged("A stored statement is missing a piece.");
      at += count;
      const value = parseJson(group.map((piece) => String((piece.value as Record<string, unknown>)["d"])).join(""));
      if (!isRecord(value)) return damaged("A stored statement is not in the expected form.");
      const date = typeof value["date"] === "string" ? parseIsoDate(value["date"]) : null;
      const sheet = parseStoredSheet(value["sheet"]);
      const commands: unknown = value["commands"];
      if (
        date === null ||
        sheet === null ||
        typeof value["commandId"] !== "string" ||
        typeof value["sheetName"] !== "string" ||
        !Array.isArray(commands) ||
        !commands.every(isFundCommand)
      ) {
        return damaged("A stored statement is not in the expected form.");
      }
      const source = {
        date,
        commandId: value["commandId"],
        sheetName: value["sheetName"],
        commands,
        sheet: value["sheet"] as StoredSheet,
      };
      found.push(source);
      byIndex.set(current.index, storedSource(source));
    }
    if (meta.schema === REVISION_SOURCES_SCHEMA && new Set(found.map((source) => source.date)).size !== found.length)
      return damaged("The revision contains multiple sources for the same date.");
  });
  return {
    sources: found,
    references: () => new Map([...byIndex].map(([index, stored]) => [stored.hash(), index])),
  };
}

export function decodeSources(rows: readonly LedgerRow[]): SourceRecord[] {
  return decodeSourceHistory(rows).sources;
}

export function checkedSources(rows: readonly LedgerRow[], decoded: Decoded): SourceRecord[] {
  const sources = decodeSources(rows);
  if (decoded.schema === REVISION_SOURCES_SCHEMA) {
    const dates = new Set(decoded.state.snapshots.map((snapshot) => snapshot.date));
    if (sources.some((source) => !dates.has(source.date)))
      return damaged("A stored bank statement does not belong to this revision.");
  }
  return sources;
}
