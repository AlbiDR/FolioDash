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

/**
 * Keeps one unfinished import on this device until it is saved or discarded. It belongs to the spreadsheet it is meant
 * for; an import begun before there was one belongs to the first that is connected.
 */
export interface ImportDrafts {
  load(workbookId: string | undefined): ImportDraft | null;
  /** Answers whether it was kept: a blocked or full store keeps nothing, and the screen says so. */
  save(workbookId: string | undefined, draft: ImportDraft): boolean;
  clear(): void;
}
