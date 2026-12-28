import type { IsoDate } from "../../core/values/iso-date";
import type { ExcelHistoryEntry, SetAsideFile } from "./excel-history";

/** An import that is not saved yet: every statement of its list, and what the person answered so far. */
export interface ImportDraft {
  readonly entries: readonly ExcelHistoryEntry[];
  readonly setAside: readonly SetAsideFile[];
  /** The answers of the money page, in that page's own form. */
  readonly answers: unknown;
  /** The person had gone on from the list to the money. */
  readonly asking: boolean;
}

/** One statement typed by hand that is not saved yet. */
export interface TypedStatementDraft {
  /** The latest saved statement when it was typed. What was bought or sold since then says nothing about a later one. */
  readonly after: IsoDate | null;
  /** The step the person was on. */
  readonly step: number;
  /** What was typed and answered, in that screen's own form. */
  readonly draft: unknown;
}

/**
 * Keeps one unfinished entry on this device until it is saved or discarded. It belongs to the spreadsheet it is meant
 * for; one begun before there was a spreadsheet belongs to the first that is connected.
 */
export interface KeptDrafts<Draft> {
  load(workbookId: string | undefined): Draft | null;
  /** Answers whether it was kept: a blocked or full store keeps nothing, and the screen says so. */
  save(workbookId: string | undefined, draft: Draft): boolean;
  clear(): void;
}
export type ImportDrafts = KeptDrafts<ImportDraft>;
export type TypedStatementDrafts = KeptDrafts<TypedStatementDraft>;
