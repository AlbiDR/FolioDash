import type { CallFailure } from "../../applications/session/session-model";
import type { LedgerReadFailure } from "../../applications/ledger/ledger-service";
import type { LedgerState } from "../../core/portfolio/ledger";
import type { IsoDate } from "../../core/values/iso-date";
import type { SourceRecord } from "../../applications/import/statement-source";
import type { TakenBackStatement } from "../../applications/session/session-model";

/** What reading the ledger can turn up. Shared by every way of reaching the person's spreadsheet. */
export type RemoteRead =
  | {
      readonly status: "ok";
      readonly state: LedgerState;
      readonly ignoredTrailingRows: number;
      readonly recoveryTarget?: string | null;
      /** Set while the latest change removed or replaced a statement, which can therefore be put back. */
      readonly takenBack?: TakenBackStatement;
      /** Dates of the retained bank statements, each of which has a readable Bank tab. */
      readonly sourceDates?: readonly IsoDate[];
      /** The retained bank statements themselves, for reading their units (FD-034). Never written back. */
      readonly sources?: readonly SourceRecord[];
    }
  | LedgerReadFailure
  | { readonly status: "workbook-unavailable" }
  | { readonly status: "refused"; readonly message: string }
  | { readonly status: "call-failed"; readonly failure: CallFailure; readonly message: string | null };

/** What saving a statement can turn up. */
export type RemoteCommit =
  | { readonly status: "committed" | "already-committed"; readonly revision: string }
  /** The reviewed revision is no longer the current one: someone else, or another tab, saved first. */
  | { readonly status: "stale" }
  | { readonly status: "rejected"; readonly messages: readonly string[] }
  | { readonly status: "damaged"; readonly message: string }
  /** Known not to have been written. Safe to try again with the same command id. */
  | { readonly status: "not-committed"; readonly message: string }
  /** The request was refused before the script ran (sign-in, access, or setup). Nothing was written. */
  | { readonly status: "not-sent"; readonly failure: "unauthorised" | "forbidden" | "not-found" }
  | { readonly status: "refused"; readonly message: string }
  /** The request may have reached the script. Check the outcome before trying again. */
  | { readonly status: "unknown"; readonly message: string };

/** What asking "was this save recorded?" can turn up. */
export type RemoteOutcome =
  | { readonly status: "committed" }
  | { readonly status: "not-found" }
  | LedgerReadFailure
  /** The outcome itself could not be read. Nothing can be said about the save. */
  | { readonly status: "unreachable" };
