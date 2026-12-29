import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { OverviewModel } from "../model/overview-model";

/** What the history needs to correct a saved statement. Left out where nothing can be changed. */
export interface Corrections {
  readonly ledger: LedgerState;
  readonly save: RemoteSave;
  readonly workbookId: string;
  readonly takenBack: TakenBackStatement | null;
  /** The app's own figures for a history, so what a correction would show is worked out in one place. */
  readonly overviewOf: (ledger: LedgerState) => OverviewModel;
  readonly onLock: (locked: boolean) => void;
}
