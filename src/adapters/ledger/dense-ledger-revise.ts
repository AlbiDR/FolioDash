import type { SourceRecord } from "../../applications/import/statement-source";
import type { CommandReceipt } from "../../applications/ledger/ledger-service";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";
import { type LedgerState, validateLedger } from "../../core/portfolio/ledger";
import { historyBefore } from "../../core/statements/statement-change";
import {
  type DenseHead,
  checkedRow,
  commitRow,
  demandOneWrite,
  preservesPrefix,
  sourceRows,
} from "./dense-ledger-write";
import { demand } from "./row-ledger-decode";
import { DENSE_REVISE_SCHEMA, DENSE_REWRITE_SCHEMA, type LedgerRow } from "./row-ledger-record";

/**
 * Prepares a revision that takes back every observation from `kept` on and appends `next`'s observations in their place.
 * The rows taken back stay in the log, so they can be put back. It is one block with one commit, bound to its
 * predecessor as an ordered append is: it is applied whole or not at all.
 *
 * Changing only the latest observation is written as schema 6, which released apps read; anything further back needs
 * schema 7. `supersedes` says the first observation taken back was deleted or corrected, so its bank statement no longer
 * belongs to the history. Without it, every observation taken back must be appended again.
 */
export function prepareDenseRevise(
  previous: DenseHead,
  next: LedgerState,
  receipt: CommandReceipt,
  kept: number,
  supersedes: boolean,
  source?: SourceRecord,
): readonly LedgerRow[] {
  demand(next.revision.length > 0 && receipt.revision === next.revision, "Invalid dense revision.");
  demand(
    receipt.commandId.length > 0 && !previous.receipts.has(receipt.commandId),
    "A dense command was already recorded.",
  );
  const take = previous.state.snapshots.length - kept;
  demand(kept >= 0 && take >= 1, "There is no observation to take back.");
  const base = historyBefore(previous.state, kept);
  const appended = next.snapshots.slice(kept);
  demand(
    preservesPrefix(base.snapshots, next.snapshots) && preservesPrefix(base.funds, next.funds),
    "A dense revision may not change what it keeps.",
  );
  const latestOnly = take === 1 && appended.length <= 1 && supersedes;
  demand(validateLedger(next, "valuation-date").length === 0, "The dense ledger breaks its own rules.");
  demand(
    source === undefined || (source.date === appended[0]?.date && source.commandId === receipt.commandId),
    "The source and receipt do not belong to the revised observation.",
  );
  const header = checkedRow(next.revision, "META", {
    schema: latestOnly ? DENSE_REVISE_SCHEMA : DENSE_REWRITE_SCHEMA,
    ...(latestOnly ? {} : { take, supersedes }),
    funds: next.funds.slice(base.funds.length),
    parent: previous.checksum,
    parentRevision: previous.state.revision,
    identity: sha256Hex(canonicalJson(receipt)),
  });
  const observations = appended.map((snapshot) => checkedRow(next.revision, "SNAPSHOT", snapshot));
  const timeline = checkedRow(
    next.revision,
    "TIMELINE",
    observations.map((row, index) => [index + 1, row.checksum]),
  );
  const payload = [header, ...observations, timeline, ...sourceRows(next.revision, source)];
  const rows = [...payload, commitRow(receipt, payload)];
  demandOneWrite(rows, "The history is too long to change this far back in one write.");
  return rows;
}
