/** One stored record. Every field is plain text so the sheet cannot retype it. */
export interface LedgerRow {
  /** The revision this record belongs to. */
  readonly revision: string;
  readonly type: "META" | "SNAPSHOT" | "TIMELINE" | "SOURCE" | "COMMIT";
  readonly payload: string;
  /** SHA-256 of the payload (for COMMIT, of the whole revision's records). */
  readonly checksum: string;
}

/** The longest payload a new record may have: a Google Sheets cell holds at most 50,000 characters, so stay well inside it. */
export const SAFE_CELL_LENGTH = 45_000;

export const SCHEMA = 1;
/** Version 2 stores the complete effective set of sources in each revision. */
export const REVISION_SOURCES_SCHEMA = 2;
/** Append-only valuation-date format. The production reader still requires an update for it. */
export const DENSE_APPEND_SCHEMA = 3;

/** Dated proposals use relative references and elect the first complete append for each predecessor. */
export const DENSE_ORDERED_SCHEMA = 4;

/** Ordered Sheets proposals that keep monthly ledger semantics and logical row references. */
export const MONTHLY_ORDERED_SCHEMA = 5;

/** A dated proposal that takes back the latest observation, and may append one in its place. */
export const DENSE_REVISE_SCHEMA = 6;

/**
 * A dated proposal that takes back several observations and appends them again, recalculated: a statement further back
 * than the latest was deleted or corrected.
 */
export const DENSE_REWRITE_SCHEMA = 7;

export function isDenseSchema(schema: unknown): boolean {
  return (
    schema === DENSE_APPEND_SCHEMA ||
    schema === DENSE_ORDERED_SCHEMA ||
    schema === DENSE_REVISE_SCHEMA ||
    schema === DENSE_REWRITE_SCHEMA
  );
}
