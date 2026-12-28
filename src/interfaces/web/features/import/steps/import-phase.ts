import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { ImportReview } from "../../../../../applications/import/import-model";

/** Where the file way of the import page stands. */
export type ImportPhase =
  | { readonly name: "idle" }
  | { readonly name: "reading" }
  | { readonly name: "batch"; readonly review: ExcelHistoryReview }
  | { readonly name: "reviewed"; readonly review: ImportReview; readonly fileName: string };

/** What is said of a file that could not be opened at all. */
export const UNREADABLE: ImportReview = { status: "unreadable-file", message: "The file could not be read." };
