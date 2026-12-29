import type { HistoryStatement } from "../../../../applications/import/history-import";
import type { RecordResult } from "../../../../applications/import/import-model";
import type { SentSave } from "../../presentation/use-save-check";

/** A file that has been read, and what saving it will do. */
export interface Ready {
  readonly name: "ready";
  readonly statements: readonly HistoryStatement[];
  readonly alreadyRecorded: number;
  readonly toSave: readonly HistoryStatement[];
}

export type Phase =
  | { readonly name: "idle" }
  /** `before` is the file that was ready when this one was chosen. */
  | { readonly name: "reading"; readonly before: Ready | null }
  | { readonly name: "problem"; readonly message: string }
  | Ready
  | { readonly name: "attaching" }
  | {
      readonly name: "attach-stopped";
      readonly failure: RecordResult;
      readonly sent: SentSave;
      readonly statements: readonly HistoryStatement[];
    }
  | { readonly name: "saving"; readonly saved: number; readonly total: number }
  | { readonly name: "done"; readonly saved: number; readonly total: number; readonly attached: number }
  | {
      readonly name: "stopped";
      readonly saved: number;
      readonly statement: HistoryStatement;
      readonly failure: RecordResult;
      readonly sent: SentSave;
      readonly statements: readonly HistoryStatement[];
    }
  | { readonly name: "checked"; readonly message: string };
