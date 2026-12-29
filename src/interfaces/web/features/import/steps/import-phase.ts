import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { ImportDraft } from "../../../../../applications/import/import-draft";
import type { Typing } from "../excel-history-types";
import type { Step } from "./step-trail";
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
  | {
      readonly name: "reviewed";
      readonly review: ImportReview;
      readonly fileName: string;
      /** The answers are given, and what they come to is on screen. */
      readonly checking?: boolean | undefined;
    };

/** What is said of a file that could not be opened at all. */
export const UNREADABLE: ImportReview = { status: "unreadable-file", message: "The file could not be read." };

/** The step the file way is at, from 1. The list says its own. */
export function fileStep(phase: ImportPhase, list: Step): Step {
  if (phase.name === "batch") return list;
  return phase.name !== "reviewed" ? 1 : phase.checking === true ? 3 : 2;
}
