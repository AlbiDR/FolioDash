import type { ArchivePlace } from "./archive-model";
import type { BackupOutcome, BackupPlace } from "./backup-model";
import type { IsoDate } from "../../core/values/iso-date";
import type { LedgerState } from "../../core/portfolio/ledger";
import type { StatementUnits } from "../../core/portfolio/share-price";
import type { RebuildReport } from "../import/rebuild";
import type { MarketPrices } from "../../core/prices/market-days";
import type { PricePlace, PriceProblem } from "../prices/price-model";
import type { FolderPlace } from "./folder-model";
import type { SheetsFound } from "./sheets-model";

export interface Workbook {
  readonly id: string;
  readonly url: string;
}

/** Why a call failed before or instead of an answer. */
export type CallFailure = "unauthorised" | "forbidden" | "not-found" | "unavailable" | "network" | "unexpected";

/** "" lets Google reuse an existing grant and session; "select_account" always shows its account chooser. */
export type SignInPrompt = "" | "select_account";

export interface SignInOptions {
  readonly prompt?: SignInPrompt;
  /** The remembered account (an email address), so Google can skip its account chooser. */
  readonly loginHint?: string;
}

export type SignInFailure = "denied" | "closed" | "blocked" | "timeout" | "unavailable";

export type SignInResult =
  | {
      readonly ok: true;
      readonly accessToken: string;
      /** How long Google says the token lasts, when it said. */ readonly expiresInSeconds?: number;
    }
  | { readonly ok: false; readonly reason: SignInFailure };

/** Short-lived Google access kept on this device, bound to the connected workbook. */
export interface GoogleSession {
  readonly clientId: string;
  readonly workbookId: string;
  readonly scope: string;
  readonly accessToken: string;
  readonly validUntil: number;
}

export interface GoogleSessionStore {
  load(clientId: string, workbookId: string, now: number): GoogleSession | null;
  save(value: GoogleSession): void;
  /** Removes whatever is kept. */
  clear(): void;
  /** Removes the kept access only if it is this one, so a newer one renewed by another window survives. */
  discard(accessToken: string): void;
}

/** The Google account that owns the person's workbook, so Google can skip its account chooser. Not a credential. */
export interface AccountHintStore {
  load(clientId: string): string | null;
  save(clientId: string, hint: string): void;
  clear(): void;
}

/** How windows of the same browser avoid opening competing Google pop-ups. */
export interface RenewalCoordination {
  /** Another window is renewing Google access right now. */
  heldElsewhere(): boolean;
  claim(): void;
  release(): void;
  /** Tells other windows this device was forgotten, so none of them writes a credential back. */
  announceForgotten(): void;
}

/** Where the person's data stands on this device. */
export type Mode =
  /** Nothing is stored here and nobody is signed in. */
  | "signed-out"
  /** A saved copy is on this device, not yet confirmed against the spreadsheet in this visit. */
  | "device-copy"
  /** Signed in during this visit and in step with the spreadsheet. */
  | "online";

/** What the last look at the spreadsheet showed. The device copy is never overwritten by a bad answer. */
export type SheetStatus =
  | "unchecked"
  | "ok"
  /** The spreadsheet cannot be opened: deleted, trashed or no longer shared with this app. */
  | "missing"
  /** The spreadsheet is reachable but holds no statements while this device has some. */
  | "emptied"
  | "damaged"
  | "update-required"
  | "not-a-ledger";

export interface SessionState {
  readonly mode: Mode;
  /**
   * connected: the last read succeeded. Routine reads preserve the current status.
   * waiting: no usable Google access, and the next click renews it quietly.
   * renewing: Google's window is open. reconnect: quiet renewal gave up, so the person is asked.
   */
  readonly connection?: "connected" | "waiting" | "renewing" | "reconnect" | "offline";
  readonly ledger: LedgerState;
  /** The units on each retained bank statement (FD-034), read on load. Not part of the ledger and never written. */
  readonly units?: readonly StatementUnits[];
  readonly workbook: Workbook | null;
  /** When the ledger was last confirmed against the spreadsheet, in milliseconds since 1970. */
  readonly syncedAt: number | null;
  readonly sheet: SheetStatus;
  readonly organization?: {
    readonly status: "pending" | "organizing" | "current" | "needs-attention";
    readonly message: string;
  };
  /** How many bank tabs the portfolio spreadsheet still has, known after the last look at its tabs. */
  readonly bankTabs?: number;
  /** Where the spreadsheet is in Drive, known once Your data has looked. */
  readonly folder?: FolderPlace;
  /** The other portfolio spreadsheets of this account, known once they were looked for in this visit. */
  readonly sheets?: SheetsFound;
  /** The statement archive, known once it was looked for in this visit. */
  readonly archive?: ArchivePlace;
  /** The backups of the spreadsheet, known once they were looked for in this visit. */
  readonly backups?: BackupPlace;
  /** The published prices between the statements, known once their file was looked for in this visit. */
  readonly prices?: PricePlace;
  /** The confirmed ones in euros, for the charts. Never part of the ledger, and no figure is worked out from them. */
  readonly market?: MarketPrices;
  /** Rows after the last commit: an interrupted write, ignored and harmless. */
  readonly trailingRows: number;
  /** The statement the latest change removed or replaced, while it can still be put back. */
  readonly takenBack?: TakenBackStatement | null;
  /** Prior history available for explicit recovery after an earlier insertion. */
  readonly recoveryTarget?: string | null;
  /** A revision operation whose outcome must be checked before another portfolio write. */
  readonly pendingRevision?: string | null;
}

export type ConnectOutcome =
  /** A newer check or account transition replaced this read; no authentication rejection is implied. */
  | { readonly status: "superseded" }
  | { readonly status: "connected"; readonly created: boolean; readonly statements: number; readonly changed: boolean }
  | { readonly status: "sign-in-failed"; readonly reason: Extract<SignInResult, { ok: false }>["reason"] }
  | { readonly status: "call-failed"; readonly failure: CallFailure }
  /** The sheet needs the person's attention; the device copy was left exactly as it was. */
  | {
      readonly status: "needs-attention";
      readonly sheet: Exclude<SheetStatus, "unchecked" | "ok">;
      readonly message: string;
    };

/** What came of using another spreadsheet on this device. Nothing is ever written to either of them. */
export type UseSheetOutcome =
  | { readonly status: "using"; readonly statements: number }
  /** A save on this device still has to be checked against the spreadsheet it was sent to. */
  | { readonly status: "unresolved-save" }
  | { readonly status: "superseded" }
  | { readonly status: "sign-in-failed"; readonly reason: SignInFailure }
  /** It could not be read, so this device goes on with the one it has. */
  | { readonly status: "failed"; readonly failure: CallFailure | "unreadable" };

export interface TakenBackStatement {
  readonly date: IsoDate;
  /** Whether another statement was saved in its place. */
  readonly replaced: boolean;
}

export type RestoreOutcome =
  | { readonly status: "restored"; readonly workbook: Workbook }
  | { readonly status: "sign-in-failed"; readonly reason: Extract<SignInResult, { ok: false }>["reason"] }
  | { readonly status: "nothing-to-restore" }
  | { readonly status: "not-needed" }
  | { readonly status: "unknown"; readonly message: string }
  | { readonly status: "failed"; readonly message: string };

export type VerifyOutcome =
  | { readonly status: "checked"; readonly report: RebuildReport; readonly dense?: true }
  | { readonly status: "sign-in-failed"; readonly reason: Extract<SignInResult, { ok: false }>["reason"] }
  | { readonly status: "needs-attention"; readonly message: string }
  | { readonly status: "failed"; readonly message: string };

/** What came of bringing the archive up to date when the person organized their data. */
export type ArchiveOutcome =
  | { readonly status: "kept"; readonly statements: number; readonly added: number }
  /** No statement is saved, so there is nothing to keep a copy of. */
  | { readonly status: "nothing" }
  | { readonly status: "superseded" }
  /** Google may have applied a change whose answer was lost. */
  | { readonly status: "unknown" }
  | { readonly status: "failed"; readonly failure: CallFailure };

/** What came of putting the spreadsheet in its Drive folder. */
/** What came of keeping the key for market prices. */
export type AddKeyOutcome =
  | { readonly status: "on" }
  /** What was typed cannot be a key, so nothing was sent. */
  | { readonly status: "not-a-key" }
  | { readonly status: "superseded" }
  | { readonly status: "sign-in-failed"; readonly reason: SignInFailure }
  | { readonly status: "failed"; readonly problem: PriceProblem };

export type FolderOutcome =
  /** `moved` is false when it was already there. */
  | { readonly status: "placed"; readonly moved: boolean }
  | { readonly status: "several" }
  /** A newer account or device context replaced this action. */
  | { readonly status: "superseded" }
  | { readonly status: "sign-in-failed"; readonly reason: SignInFailure }
  /** Google may have applied a change whose answer was lost. */
  | { readonly status: "unknown" }
  | { readonly status: "failed"; readonly failure: CallFailure };

/** What came of removing the old bank tabs, which only happens when the person ticked it. */
export type BankTabsOutcome =
  /** `kept` names the ones that stayed: changed, in use, or with no page in the archive. */
  | { readonly status: "removed"; readonly removed: number; readonly kept: readonly string[] }
  /** Nothing was removed, because what has to hold their pages first is not complete. */
  | { readonly status: "waiting"; readonly for: "archive" | "backup" }
  | { readonly status: "superseded" }
  /** Google may have removed a group whose answer was lost. */
  | { readonly status: "unknown"; readonly removed: number }
  | { readonly status: "failed"; readonly failure: CallFailure; readonly removed: number };

export type TidyOutcome =
  | {
      readonly status: "tidied";
      /** The bank tabs that were rebuilt: none once the archive holds their pages. */
      readonly months: number;
      readonly withoutStatement: number;
      readonly consolidatedTabs?: number;
      readonly preservedTabs?: number;
      /** What came of putting the sheet in its Drive folder, which only an organization the person asked for does. */
      readonly folder?: FolderOutcome;
      /** What came of bringing the statement archive up to date, once the sheet is in its folder. */
      readonly archive?: ArchiveOutcome;
      /** What came of keeping a backup, once there is a place for it. */
      readonly backup?: BackupOutcome;
      readonly bankTabs?: BankTabsOutcome;
    }
  | { readonly status: "sign-in-failed"; readonly reason: Extract<SignInResult, { ok: false }>["reason"] }
  | { readonly status: "needs-attention"; readonly message: string }
  | { readonly status: "failed"; readonly message: string };
