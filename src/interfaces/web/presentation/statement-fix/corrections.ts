import type { RemoteSave } from "../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../applications/session/session-model";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import type { EuroCents } from "../../../../core/values/money";

/** What the panel reads of a fund's own figures. */
export interface FixFund {
  readonly isin: string;
  readonly name: string;
  readonly status: "active" | "closed";
  readonly latest: {
    readonly gain: EuroCents;
    readonly netInvested: EuroCents;
    readonly totalInvested: EuroCents;
  } | null;
}

/** What is needed to correct a saved statement. Left out where nothing can be changed. */
export interface Corrections {
  readonly ledger: LedgerState;
  readonly save: RemoteSave;
  readonly workbookId: string;
  readonly takenBack: TakenBackStatement | null;
  /** The app's own figures for a history, so what a correction would show is worked out in one place. */
  readonly overviewOf: (ledger: LedgerState) => { readonly funds: readonly FixFund[] };
  readonly onLock: (locked: boolean) => void;
}
