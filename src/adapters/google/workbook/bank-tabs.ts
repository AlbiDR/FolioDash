import type { BankTabsOutcome } from "../../../applications/session/session-model";
import { asRecord } from "../../../core/values/record";
import { type RestClient, type RestResult, callRest, wroteNothing } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";
import { SHEETS, fail, quotedRange } from "./sheets-api";
import { type ArchivePage, type StatementArchive, valuesOf } from "./statement-archive";
import { BANK_ROLE, type TabInfo, isBankTab, listTabs } from "./tabs";
import { numberedView, viewValues } from "./view-match";

/** How many tabs are read, compared and removed at a time: little time passes between the look and the removal. */
const GROUP = 40;

/** The statement a tab was made for, or null for one that is not exactly as the app names it. */
function roleOf(tab: TabInfo): string | null {
  if (tab.financialRecords || tab.expenseRecords || tab.checkpointRecords || tab.viewRoles.length > 1) return null;
  const role = tab.viewRoles[0] ?? tab.title.replace(/ \([1-9]\d*\)$/u, "");
  return BANK_ROLE.test(role) && (tab.title === role || numberedView(tab.title, role)) ? role : null;
}

/** The formulas of the person's own tabs. A bank tab that one of them reads must stay. */
async function ownFormulas(
  rest: RestClient,
  token: string,
  id: string,
  tabs: readonly TabInfo[],
): Promise<RestResult<readonly string[]>> {
  const own = tabs.filter(
    (tab) =>
      tab.viewRoles.length === 0 &&
      !isBankTab(tab) &&
      !tab.financialRecords &&
      !tab.expenseRecords &&
      !tab.checkpointRecords &&
      tab.title !== LEDGER_TAB,
  );
  if (own.length === 0) return { ok: true, value: [] };
  const read = await valuesOf(
    rest,
    token,
    id,
    own.map((tab) => tab.title),
  );
  if (!read.ok) return read;
  const cells = (read.value as unknown[][][]).flat(2);
  return {
    ok: true,
    value: cells.filter((cell): cell is string => typeof cell === "string" && cell.startsWith("=")),
  };
}

/** The tabs that hold a note or a chart, which their values do not show. */
async function annotated(
  rest: RestClient,
  token: string,
  id: string,
  titles: readonly string[],
): Promise<RestResult<ReadonlySet<number>>> {
  const ranges = titles.map((title) => `ranges=${encodeURIComponent(quotedRange(title))}`).join("&");
  const fields = "sheets(properties(sheetId),charts(chartId),data(rowData(values(note))))";
  const answer = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(id)}?${ranges}&fields=${encodeURIComponent(fields)}`,
  });
  if (!answer.ok) return answer;
  const sheets = asRecord(answer.value)?.["sheets"];
  if (!Array.isArray(sheets)) return fail("unexpected");
  const found = new Set<number>();
  for (const entry of sheets as unknown[]) {
    const sheet = asRecord(entry);
    const charts = sheet?.["charts"];
    const holds =
      (Array.isArray(charts) && charts.length > 0) || JSON.stringify(sheet?.["data"] ?? []).includes('"note"');
    const sheetId = asRecord(sheet?.["properties"])?.["sheetId"] ?? 0;
    if (holds && typeof sheetId === "number") found.add(sheetId);
  }
  return { ok: true, value: found };
}

/**
 * Removes the bank tabs of the portfolio spreadsheet that the archive has made superfluous, a group at a time. A tab goes
 * only when all of this holds: a retained statement is behind it, the archive page read now says exactly what that statement
 * does, and the tab does too, under the name the app gave it, with no note, no chart and no formula elsewhere that reads
 * it. Every other bank tab stays and is named in the answer. The hidden records are never touched.
 */
export async function removeBankTabs(
  rest: RestClient,
  token: string,
  workbookId: string,
  archive: StatementArchive,
  pages: readonly ArchivePage[],
  alive: () => boolean,
): Promise<BankTabsOutcome> {
  const listed = await listTabs(rest, token, workbookId);
  if (!listed.ok) return { status: "failed", failure: listed.failure, removed: 0 };
  const formulas = await ownFormulas(rest, token, workbookId, listed.value);
  if (!formulas.ok) return { status: "failed", failure: formulas.failure, removed: 0 };
  const byTitle = new Map(pages.map((page) => [page.title, page]));
  const candidates = listed.value.flatMap((tab) => {
    const page = byTitle.get(roleOf(tab) ?? "");
    const copy = page === undefined ? undefined : archive.pages.get(page.title);
    const read = formulas.value.some((formula) => formula.includes(tab.title));
    return page === undefined || copy?.mark !== page.mark || read ? [] : [{ tab, page, copy }];
  });
  const gone = new Set<number>();
  for (let at = 0; at < candidates.length; at += GROUP) {
    const group = candidates.slice(at, at + GROUP);
    const titles = group.map(({ tab }) => tab.title);
    const [kept, held, marked] = await Promise.all([
      valuesOf(
        rest,
        token,
        archive.id,
        group.map(({ copy }) => copy.title),
      ),
      valuesOf(rest, token, workbookId, titles),
      annotated(rest, token, workbookId, titles),
    ]);
    if (!kept.ok) return { status: "failed", failure: kept.failure, removed: gone.size };
    if (!held.ok) return { status: "failed", failure: held.failure, removed: gone.size };
    if (!marked.ok) return { status: "failed", failure: marked.failure, removed: gone.size };
    const same = group.filter(({ tab, page }, index) => {
      const values = (grid: ArchivePage["grid"]): string =>
        viewValues(grid.cells.map((row) => row.map((cell) => cell.value)));
      const expected = values(page.grid);
      if (marked.value.has(tab.id) || viewValues(kept.value[index]) !== expected) return false;
      const shown = viewValues(held.value[index]);
      const older = typeof page.legacyGrids === "function" ? page.legacyGrids() : (page.legacyGrids ?? []);
      return shown === expected || older.some((grid) => shown === values(grid));
    });
    if (same.length === 0) continue;
    if (!alive()) return { status: "superseded" };
    const removed = await callRest(rest, token, {
      method: "POST",
      url: `${SHEETS}/${encodeURIComponent(workbookId)}:batchUpdate`,
      body: { requests: same.map(({ tab }) => ({ deleteSheet: { sheetId: tab.id } })) },
    });
    if (!removed.ok) {
      if (wroteNothing(removed.failure)) return { status: "failed", failure: removed.failure, removed: gone.size };
      // The answer was lost: the batch applies whole or not at all, so looking once tells which. It is never sent again.
      const after = await listTabs(rest, token, workbookId);
      if (!after.ok || after.value.some((tab) => same.some((entry) => entry.tab.id === tab.id)))
        return { status: "unknown", removed: gone.size };
    }
    for (const { tab } of same) gone.add(tab.id);
  }
  return {
    status: "removed",
    removed: gone.size,
    kept: listed.value.filter((tab) => isBankTab(tab) && !gone.has(tab.id)).map((tab) => tab.title),
  };
}
