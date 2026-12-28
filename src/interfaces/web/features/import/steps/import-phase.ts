import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { ImportDraft } from "../../../../../applications/import/import-draft";
import type { Typing } from "../excel-history-types";
import type { ImportReview } from "../../../../../applications/import/import-model";

/** Where the file way of the import page stands. */
export type ImportPhase =
  | { readonly name: "idle" }
  | { readonly name: "reading" }
  | {
      readonly name: "batch";
      readonly review: ExcelHistoryReview;
      /** What was said of these statements before the page was left. */
      readonly resumed?: Pick<ImportDraft, "answers" | "asking"> | undefined;
      /** The list opens on the form for a month. */
      readonly typing?: Typing | undefined;
    }
  | { readonly name: "reviewed"; readonly review: ImportReview; readonly fileName: string };

/** What is said of a file that could not be opened at all. */
export const UNREADABLE: ImportReview = { status: "unreadable-file", message: "The file could not be read." };
