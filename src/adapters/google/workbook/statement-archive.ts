import { type RestClient, type RestFailure, type RestResult, callRest } from "../rest";
import { asRecord } from "../../../core/values/record";
import { type GridTab, ORGANIZATION_GROUP_TABS, writeGridTabs } from "../google-workbook";
import type { FolderIdentity } from "./drive-folder";
import { SHEETS, fail, openUrl, quotedRange } from "./sheets-api";
import { type TabInfo, listTabs } from "./tabs";
import { type FileTag, makeTaggedFile, taggedFiles } from "./tagged-files";
import { viewValues } from "./view-match";

/** A tab of the archive. Its mark names the save it was made from, so a page that is missing or old is told apart. */
export type ArchivePage = GridTab & { readonly mark: string };

/** The archive file, and the pages it holds by the title they were given: the person may have renamed a tab. */
export interface StatementArchive {
  readonly id: string;
  readonly url: string;
  readonly pages: ReadonlyMap<string, { readonly title: string; readonly mark: string }>;
}

export type ArchiveResult =
  | { readonly status: "ready"; readonly archive: StatementArchive }
  | { readonly status: "failed"; readonly failure: RestFailure; readonly uncertain: boolean };

const archiveTag = (identity: FolderIdentity): FileTag => ({
  key: identity.propertyKey,
  value: "statements-v1",
  mimeType: "application/vnd.google-apps.spreadsheet",
});

const pagesOf = (tabs: readonly TabInfo[]): StatementArchive["pages"] =>
  new Map(tabs.flatMap(({ title, mark = "", viewRoles }) => viewRoles.map((role) => [role, { title, mark }] as const)));

async function openArchive(rest: RestClient, token: string, id: string): Promise<RestResult<StatementArchive>> {
  const tabs = await listTabs(rest, token, id);
  return tabs.ok ? { ok: true, value: { id, url: openUrl(id), pages: pagesOf(tabs.value) } } : tabs;
}

/** The archive, or null when there is none. It reads only. With more than one, every device uses the oldest. */
export async function findArchive(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
): Promise<RestResult<StatementArchive | null>> {
  const files = await taggedFiles(rest, token, archiveTag(identity));
  if (!files.ok) return files;
  const [oldest] = files.value;
  return oldest === undefined ? { ok: true, value: null } : openArchive(rest, token, oldest.id);
}

/** The archive, made in the FolioDash folder when there is none: one request names, tags and places it. */
export async function ensureArchive(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  folderId: string,
): Promise<ArchiveResult> {
  const failed = (failure: RestFailure): ArchiveResult => ({ status: "failed", failure, uncertain: false });
  const found = await findArchive(rest, token, identity);
  if (!found.ok) return failed(found.failure);
  if (found.value !== null) return { status: "ready", archive: found.value };
  const made = await makeTaggedFile(rest, token, archiveTag(identity), `${identity.title} statements`, folderId);
  if (made.status === "failed") return made;
  const opened = await openArchive(rest, token, made.file.id);
  return opened.ok ? { status: "ready", archive: opened.value } : failed(opened.failure);
}

/** What the tabs hold, formulas as they are written, in the order asked. */
export async function valuesOf(
  rest: RestClient,
  token: string,
  id: string,
  titles: readonly string[],
): Promise<RestResult<readonly unknown[]>> {
  const ranges = titles.map((title) => `ranges=${encodeURIComponent(quotedRange(title))}`).join("&");
  const read = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(id)}/values:batchGet?${ranges}&valueRenderOption=FORMULA`,
  });
  if (!read.ok) return read;
  const found = asRecord(read.value)?.["valueRanges"];
  if (!Array.isArray(found) || found.length !== titles.length) return fail("unexpected");
  return { ok: true, value: found.map((range: unknown) => asRecord(range)?.["values"] ?? []) };
}

/** The empty tab Google puts in every new file. It goes with the first pages, because a file always needs one tab. */
async function starterTab(rest: RestClient, token: string, id: string): Promise<RestResult<readonly number[]>> {
  const tabs = await listTabs(rest, token, id);
  if (!tabs.ok) return tabs;
  const [only, ...others] = tabs.value;
  if (only === undefined || others.length > 0 || only.viewRoles.length > 0) return { ok: true, value: [] };
  const values = await valuesOf(rest, token, id, [only.title]);
  if (!values.ok) return values;
  return { ok: true, value: viewValues(values.value[0]) === viewValues([]) ? [only.id] : [] };
}

/**
 * Writes pages into the archive, a group at a time, and reads each group back before it counts. `done` is told of every
 * group that was found as written, so a run that is cut short keeps what it did, and the next one goes on from there.
 */
export async function writeArchivePages(
  rest: RestClient,
  token: string,
  archive: StatementArchive,
  pages: readonly ArchivePage[],
  options: { readonly alive: () => boolean; readonly done: (group: readonly ArchivePage[]) => void },
): Promise<RestResult<true>> {
  if (pages.length === 0) return { ok: true, value: true };
  const starter: RestResult<readonly number[]> =
    archive.pages.size > 0 ? { ok: true, value: [] } : await starterTab(rest, token, archive.id);
  if (!starter.ok) return starter;
  for (let at = 0; at < pages.length; at += ORGANIZATION_GROUP_TABS) {
    const group = pages.slice(at, at + ORGANIZATION_GROUP_TABS);
    if (!options.alive()) return fail("unexpected");
    const written = await writeGridTabs(rest, token, archive.id, group, {
      alive: options.alive,
      ...(at === 0 ? { retire: starter.value } : {}),
    });
    if (!written.ok) return written;
    const read = await valuesOf(
      rest,
      token,
      archive.id,
      group.map((page) => archive.pages.get(page.title)?.title ?? page.title),
    );
    if (!read.ok) return read;
    const same = group.every(
      (page, index) =>
        viewValues(read.value[index]) === viewValues(page.grid.cells.map((row) => row.map((cell) => cell.value))),
    );
    if (!same) return fail("unexpected");
    options.done(group);
  }
  return { ok: true, value: true };
}
