import { XLSX_LIMITS } from "../../../../adapters/xlsx/xlsx-error";
import { readXlsx } from "../../../../adapters/xlsx/xlsx-reader";
import type { IsoDate } from "../../../../core/values/iso-date";
import { statementDateCandidate } from "../../../../core/statements/statement-date";
import type {
  ImportFile,
  ImportPreparer,
  ImportReview,
  ReviewedSheet,
} from "../../../../applications/import/import-model";
import { reviewSheet } from "./review-sheet";
import { browserLocalDate } from "./local-date";

/**
 * The composition root's import port: reads a spreadsheet, finds the sheets that
 * look like a bank holdings sheet, checks each one, and proposes a statement
 * date. Pure of storage and network, so it is testable with synthetic files.
 */
export function createImportPreparer(localDateOf: (milliseconds: number) => IsoDate | null): ImportPreparer {
  return async (file: ImportFile): Promise<ImportReview> => {
    if (file.size > XLSX_LIMITS.maxFileBytes) {
      return { status: "unreadable-file", message: "This file is larger than the supported size." };
    }
    const result = await readXlsx(await file.read());
    if (!result.ok) return { status: "unreadable-file", message: result.message };

    const sheets: ReviewedSheet[] = [];
    const ignoredSheets: string[] = [];
    for (const entry of result.sheets) {
      const sheet = reviewSheet(entry.name, entry.sheet);
      if (sheet === null) ignoredSheets.push(entry.name);
      else sheets.push(sheet);
    }
    return {
      status: "reviewed",
      sheets,
      ignoredSheets,
      workbookSheetCount: result.sheets.length,
      dateCandidate: statementDateCandidate({
        created: result.created,
        fileName: file.name,
        lastModified: file.lastModified,
        localDateOf,
      }),
    };
  };
}

export const prepareImport: ImportPreparer = createImportPreparer(browserLocalDate);
