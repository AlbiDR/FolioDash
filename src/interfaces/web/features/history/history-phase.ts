import type { HistoryStatement } from "../../../../applications/import/history-import";
import type { RecordResult } from "../../../../applications/import/import-model";
import type { SentSave } from "../../presentation/use-save-check";

export type Phase =
  | { readonly name: "idle" }
  | { readonly name: "reading" }
  | { readonly name: "problem"; readonly message: string }
  | {
      readonly name: "ready";
      readonly statements: readonly HistoryStatement[];
      readonly alreadyRecorded: number;
      readonly toSave: readonly HistoryStatement[];
    }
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
