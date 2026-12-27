/** A folder in the person's Google Drive that carries FolioDash's tag. */
export interface DriveFolder {
  readonly id: string;
  readonly url: string;
  /** When Google says it was made, as an ISO timestamp. */
  readonly createdTime: string;
}

/** Where the spreadsheet is, seen from the FolioDash folder. */
export type FolderPlace =
  | { readonly status: "none" }
  | { readonly status: "inside"; readonly folder: DriveFolder }
  | { readonly status: "outside"; readonly folder: DriveFolder }
  /** Several folders carry the tag and the spreadsheet is in none of them. */
  | { readonly status: "several"; readonly folders: readonly DriveFolder[] };
