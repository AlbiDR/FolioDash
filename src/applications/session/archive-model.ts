/** The statement archive: a second spreadsheet with a readable copy of each bank statement. Nothing is read from it. */
export type ArchivePlace =
  /** None has been made. `statements` is how many could go into one. */
  | { readonly status: "none"; readonly statements: number }
  /** `waiting` statements are saved in the record and not copied into the archive yet. */
  | { readonly status: "ready"; readonly url: string; readonly statements: number; readonly waiting: number };
