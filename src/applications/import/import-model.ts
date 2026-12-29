import type { FundChange, StatementCorrection, StatementChangeResult } from "../../core/statements/statement-change";
import type { FundCommand, StatementInput } from "../../core/statements/import-plan";
import type { IsoDate } from "../../core/values/iso-date";
import type { LedgerState, StatementCadence } from "../../core/portfolio/ledger";
import type { ListedShares } from "../../core/statements/share-moves";
import type { RawSheet } from "../../core/statements/raw-sheet";
import type { AttachItem, StatementSource } from "../ledger/ledger-service";
import type { EuroCents } from "../../core/values/money";
import type { DateCandidate } from "../../core/statements/statement-date";

/** A file the user chose, as the screen needs it. Wrapping the browser's File keeps the logic testable. */
export interface ImportFile {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number | null;
  read(): Promise<Uint8Array>;
}

export interface ReviewFund {
  readonly isin: string;
  readonly name: string;
  readonly marketValue: EuroCents;
}

export interface ReviewCategory {
  readonly label: string;
  readonly subtotal: EuroCents | null;
  /** Whether its money is part of the portfolio. */
  readonly tracked: boolean;
  /** False when the reader has no rule for it: it is left out only once the person agrees (FD-037). */
  readonly known: boolean;
}

export interface ReviewAdjustment {
  readonly cell: string | null;
  readonly message: string;
}

export interface ReviewIssue {
  readonly code: string;
  readonly cell: string | null;
  readonly message: string;
  /** For figures that do not agree: what the parts make, and what the file says. Shown as amounts, so they can be hidden. */
  readonly figures?: { readonly made: EuroCents; readonly says: EuroCents };
}

export interface ReviewStatement {
  readonly funds: readonly ReviewFund[];
  readonly fundsSubtotal: EuroCents;
  readonly categories: readonly ReviewCategory[];
  readonly total: EuroCents | null;
  readonly adjustments: readonly ReviewAdjustment[];
  /** The shares of each fund and what one cost in euros, where the file gives them. */
  readonly shares?: ListedShares;
}

export type SheetOutcome =
  | { readonly ok: true; readonly statement: ReviewStatement }
  | { readonly ok: false; readonly issues: readonly ReviewIssue[] };

export interface ReviewedSheet {
  readonly name: string;
  /** A date proposed from this sheet's name; never the workbook's creation date. */
  readonly dateCandidate?: IsoDate | null;
  readonly outcome: SheetOutcome;
  /** The sheet exactly as read from the file, kept with the month it becomes. */
  readonly raw: RawSheet;
}

export type ImportReview =
  | { readonly status: "unreadable-file"; readonly message: string }
  /** `sheets` holds every sheet that looks like a bank holdings sheet; it may be empty. */
  | {
      readonly status: "reviewed";
      readonly sheets: readonly ReviewedSheet[];
      readonly dateCandidate: DateCandidate | null;
      readonly workbookSheetCount?: number;
      readonly ignoredSheets?: readonly string[];
    };

/** One fund as typed by hand. `shares` and `cost` are plain decimal text such as `12.345`, never Italian notation. */
export interface ManualSheetFund {
  readonly isin: string;
  readonly name: string;
  readonly marketValue: EuroCents;
  readonly shares?: string;
  readonly cost?: string;
}

/** Lays a typed statement out as the bank's own holdings sheet, so it is saved and read exactly like an imported one. */
export type ManualSheetBuilder = (funds: readonly ManualSheetFund[]) => RawSheet;

/** Reads and checks a file entirely in the browser. Nothing is saved or sent anywhere. */
export type ImportPreparer = (file: ImportFile) => Promise<ImportReview>;

export type { IsoDate };

/** What the user reviewed and confirmed, before it is saved. */
export interface RecordRequest {
  readonly date: IsoDate;
  readonly statement: StatementInput;
  readonly commands: readonly FundCommand[];
  /** The bank statement behind this month, saved beside it so the ledger can always be rebuilt. */
  readonly source?: StatementSource;
}

export type RecordResult =
  /** Saved to the spreadsheet and read back; `ledger` is what the spreadsheet now holds. */
  | { readonly status: "recorded"; readonly ledger: LedgerState }
  /** Saved, but the ledger could not be read back afterwards. */
  | { readonly status: "saved-not-reloaded" }
  /** Known not to have been saved, so trying again is safe. */
  | { readonly status: "not-saved"; readonly message: string }
  /** The reviewed ledger is no longer the current one. Nothing was saved. */
  | { readonly status: "stale" }
  | { readonly status: "rejected"; readonly messages: readonly string[] }
  | { readonly status: "damaged"; readonly message: string }
  /** The save may or may not have happened. Check before trying again. */
  | { readonly status: "unknown"; readonly message: string };

export type CheckResult =
  | { readonly status: "recorded"; readonly ledger: LedgerState }
  | { readonly status: "saved-not-reloaded" }
  /** The ledger shows this save did not happen, so trying again is safe. */
  | { readonly status: "not-recorded" }
  | { readonly status: "cannot-tell"; readonly message: string };

/**
 * A change to the saved history other than a statement after the last one. `undo` puts back what the last removal or
 * replacement took out. `amend` corrects the figures of funds on a saved statement and which funds it holds: any change on
 * the newest one, and on an older one only taking off a fund that it is the first to list. `insert` puts a statement before a saved one, whose own decisions then are `next` (FD-041).
 */
export type StatementChange =
  | { readonly kind: "remove"; readonly of: IsoDate }
  | { readonly kind: "undo" }
  | {
      readonly kind: "amend";
      readonly of: IsoDate;
      readonly funds: readonly StatementCorrection[];
      /** Funds added, sold, kept, bought again or taken off; applied before `funds`. */
      readonly changes?: readonly FundChange[];
      readonly date?: IsoDate;
    }
  | ({ readonly kind: "insert"; readonly next: readonly FundCommand[] } & RecordRequest)
  | ({ readonly kind: "replace"; readonly of: IsoDate } & RecordRequest);

/** Saves to the user's own Google spreadsheet. Offered only once the user has connected. */
export interface RemoteSave {
  /** Present where statements are saved by valuation date, which this change needs. */
  revise?(change: StatementChange, commandId: string, expectedRevision: string): Promise<RecordResult>;
  readonly cadence?: StatementCadence;
  /** Present while a statement further back is being corrected: what recording it does to the ones after it. */
  readonly outlook?: {
    /** The history as it is saved now. */
    readonly current: LedgerState;
    readonly after: (reviewed: LedgerState) => StatementChangeResult;
  };
  newCommandId(): string;
  record(request: RecordRequest, commandId: string, expectedRevision: string): Promise<RecordResult>;
  recoverRevision?(
    targetRevision: string,
    commandId: string,
    expectedRevision: string,
    expectedWorkbookId: string,
  ): Promise<RecordResult>;
  /**
   * Resolves a save whose result was lost, without writing anything. `expectedWorkbookId` is the workbook connected when
   * the save was sent: the same command is never found in another one, and that must not read as "not recorded".
   */
  check(commandId: string, expectedWorkbookId: string): Promise<CheckResult>;
  /**
   * Adds bank statements to months that are already saved, in one request. Nothing
   * saved changes, and a statement that does not reproduce its month is refused.
   */
  attach(items: readonly AttachItem[], commandId: string, expectedRevision: string): Promise<RecordResult>;
  /** The months that already have a stored bank statement, or null when they could not be read. */
  statementDates(): Promise<ReadonlySet<IsoDate> | null>;
}
