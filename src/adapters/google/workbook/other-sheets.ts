import type { OtherSheet, SheetContents, SheetsFound } from "../../../applications/session/sheets-model";
import { asRecord } from "../../../core/values/record";
import { readExpenses } from "../direct-expenses";
import { readDirect } from "../direct-ledger";
import type { WorkbookIdentity } from "../google-workbook";
import { type RestClient, type RestResult, callRest } from "../rest";
import { REPLACED_BY } from "./backup-restore";
import { DRIVE, fail, openUrl } from "./sheets-api";
import { type TaggedFile, taggedFiles } from "./tagged-files";

const SPREADSHEET = "application/vnd.google-apps.spreadsheet";

/** What one spreadsheet holds; null when its records cannot be used, "closed" when a restore put it aside. */
async function contentsOf(
  rest: RestClient,
  token: string,
  file: TaggedFile,
): Promise<RestResult<SheetContents | "closed" | null>> {
  const [portfolio, expenses] = await Promise.all([
    readDirect(rest, token, file.id, true),
    readExpenses(rest, token, file.id),
  ]);
  if (portfolio.status === "call-failed") return fail(portfolio.failure);
  if (expenses.status === "unavailable") return fail("unavailable");
  if (portfolio.status !== "ok") {
    const closed = portfolio.status === "workbook-unavailable" || portfolio.status === "refused";
    return { ok: true, value: closed && file.properties[REPLACED_BY] !== undefined ? "closed" : null };
  }
  if (expenses.status === "damaged") return { ok: true, value: null };
  return {
    ok: true,
    value: {
      statements: portfolio.state.snapshots.map((snapshot) => snapshot.date),
      expenseDays: expenses.status === "ok" ? expenses.days.length : 0,
    },
  };
}

/**
 * Looks for portfolio spreadsheets beside the one in use, and whether that one is in the trash. It reads only. Unless every
 * answer came, nothing is said: half a look must not call a spreadsheet the only one.
 */
export async function lookForSheets(
  rest: RestClient,
  token: string,
  identity: WorkbookIdentity,
  currentId: string,
): Promise<RestResult<SheetsFound>> {
  const tag = { key: identity.propertyKey, value: identity.propertyValue, mimeType: SPREADSHEET };
  const [files, own] = await Promise.all([
    taggedFiles(rest, token, tag),
    callRest(rest, token, { method: "GET", url: `${DRIVE}/${encodeURIComponent(currentId)}?fields=trashed` }),
  ]);
  if (!files.ok) return files;
  if (!own.ok) return own;
  const others: OtherSheet[] = [];
  for (const file of files.value) {
    if (file.id === currentId) continue;
    const holds = await contentsOf(rest, token, file);
    if (!holds.ok) return holds;
    if (holds.value === "closed") continue;
    const made = Date.parse(file.createdTime);
    others.push({
      workbook: { id: file.id, url: openUrl(file.id) },
      made: Number.isNaN(made) ? null : made,
      holds: holds.value,
    });
  }
  return { ok: true, value: { inTrash: asRecord(own.value)?.["trashed"] === true, others } };
}
