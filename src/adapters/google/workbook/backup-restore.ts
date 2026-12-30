import type { BackupProblem } from "../../../applications/session/backup-model";
import type { Workbook } from "../../../applications/session/session-model";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { asRecord } from "../../../core/values/record";
import { type RestClient, type RestResult, callRest } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";
import type { WorkbookIdentity } from "../google-workbook";
import {
  BACKUP_KEYS,
  type CheckedSheet,
  backupTag,
  checkSheet,
  copyFile,
  patchFile,
  problemOf,
  readRecords,
  trashFile,
} from "./backups";
import { parentsOf } from "./drive-folder";
import { DRIVE, SHEETS, openUrl } from "./sheets-api";
import { listTabs } from "./tabs";
import { taggedFiles } from "./tagged-files";

/** The records tab of a sheet that was put aside. No version of the app reads or writes records under this name. */
const CLOSED_LEDGER_TAB = `${LEDGER_TAB} (set aside)`;
/** On a sheet that was put aside: the file that took its place. */
export const REPLACED_BY = "foliodash.replacedBy";
/** On a restored sheet: the file whose place it took. It leads there when the old file itself is gone. */
const TOOK_OVER = "foliodash.tookOver";
const SPREADSHEET = "application/vnd.google-apps.spreadsheet";
const RESTORING = "restoring-v1";

export type BackupRestoreResult =
  | {
      readonly status: "restored";
      readonly workbook: Workbook;
      readonly statements: number;
    }
  /** Known to have changed nothing. */
  | { readonly status: "failed"; readonly problem: BackupProblem }
  | { readonly status: "unknown" };

/** Renames the records tab. A sheet that already has the new name, or has neither, needs nothing. */
async function renameLedger(
  rest: RestClient,
  token: string,
  id: string,
  from: string,
  to: string,
): Promise<RestResult<unknown>> {
  const tabs = await listTabs(rest, token, id);
  if (!tabs.ok) return tabs;
  const tab = tabs.value.find((entry) => entry.title === from);
  if (tab === undefined) return { ok: true, value: null };
  return callRest(rest, token, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(id)}:batchUpdate`,
    body: {
      requests: [
        {
          updateSheetProperties: {
            properties: { sheetId: tab.id, title: to },
            fields: "title",
          },
        },
      ],
    },
  });
}

interface FileState {
  readonly properties: Record<string, unknown>;
  readonly trashed: boolean;
}

async function stateOf(rest: RestClient, token: string, id: string): Promise<FileState | null> {
  const answer = await callRest(rest, token, {
    method: "GET",
    url: `${DRIVE}/${encodeURIComponent(id)}?fields=appProperties,trashed`,
  });
  if (!answer.ok) return null;
  const file = asRecord(answer.value);
  return {
    properties: asRecord(file?.["appProperties"]) ?? {},
    trashed: file?.["trashed"] === true,
  };
}

/** Whether a restore closed this sheet. One that only carries a pointer is still the sheet in use. */
async function wasClosed(rest: RestClient, token: string, id: string): Promise<boolean> {
  const tabs = await listTabs(rest, token, id);
  if (!tabs.ok) return false;
  const titles = tabs.value.map((tab) => tab.title);
  return titles.includes(CLOSED_LEDGER_TAB) && !titles.includes(LEDGER_TAB);
}

const becomeMain = (
  rest: RestClient,
  token: string,
  id: string,
  identity: WorkbookIdentity,
  replaced: string | null,
): Promise<RestResult<unknown>> =>
  patchFile(rest, token, id, {
    name: identity.title,
    appProperties: {
      [identity.propertyKey]: identity.propertyValue,
      ...(replaced === null ? {} : { [TOOK_OVER]: replaced }),
    },
  });

/**
 * Puts a backup in the place of the sheet, in an order that can stop anywhere:
 *
 * 1. a copy of the backup is made and checked, under a tag nobody looks for;
 * 2. the sheet in use gets a pointer to it;
 * 3. the sheet in use is closed: its records tab is renamed, so no device writes there any more;
 * 4. the copy becomes the sheet;
 * 5. the old sheet goes to Backups.
 *
 * Until step 3 nothing changed. From step 3 on, any device that opens the closed sheet follows the pointer and finishes
 * step 4 (`replacementOf`). The backup itself is never touched, and the two histories are never mixed.
 */
export async function restoreBackup(
  rest: RestClient,
  token: string,
  identity: WorkbookIdentity,
  request: {
    readonly backupId: string;
    readonly current: Workbook | null;
    /** What the sheet in use holds, when its records passed their checks. */
    readonly held: CheckedSheet | null;
    readonly shelfId: string;
    readonly run: string;
    readonly day: string;
  },
): Promise<BackupRestoreResult> {
  const { backupId, current, shelfId } = request;
  const failed = (problem: BackupProblem): BackupRestoreResult => ({
    status: "failed",
    problem,
  });
  const around = await parentsOf(rest, token, shelfId);
  if (!around.ok) return failed(problemOf(around.failure));
  const copied = await copyFile(rest, token, backupId, {
    name: `${identity.title} being restored`,
    tag: { key: identity.propertyKey, value: RESTORING, mimeType: SPREADSHEET },
    run: request.run,
    parent: around.value[0] ?? "root",
  });
  if (!copied.ok) return failed(problemOf(copied.failure));
  const id = copied.value;
  const giveUp = async (problem: BackupProblem): Promise<BackupRestoreResult> => {
    await trashFile(rest, token, id);
    return failed(problem);
  };
  // A sheet that was put aside by an earlier restore is opened again, in the copy only.
  const opened = await renameLedger(rest, token, id, CLOSED_LEDGER_TAB, LEDGER_TAB);
  if (!opened.ok) return giveUp(problemOf(opened.failure));
  const [original, closed, copy, checked] = await Promise.all([
    readRecords(rest, token, backupId),
    readRecords(rest, token, backupId, CLOSED_LEDGER_TAB),
    readRecords(rest, token, id),
    checkSheet(rest, token, id),
  ]);
  const source = original.ok ? original : closed;
  if (!source.ok) return giveUp(problemOf(source.failure));
  if (!copy.ok) return giveUp(problemOf(copy.failure));
  if (typeof checked === "string") return giveUp(checked);
  if (canonicalJson(copy.value) !== canonicalJson(source.value)) return giveUp("unconfirmed");
  const ready = await patchFile(rest, token, id, {
    appProperties: { [BACKUP_KEYS.checked]: "1" },
  });
  if (!ready.ok) return giveUp(problemOf(ready.failure));

  if (current !== null) {
    const pointed = await patchFile(rest, token, current.id, {
      appProperties: { [REPLACED_BY]: id },
    });
    // A sheet that is gone for good needs no pointer, and none can be put on it.
    if (!pointed.ok && pointed.failure !== "not-found") return giveUp(problemOf(pointed.failure));
    const shut = await renameLedger(rest, token, current.id, LEDGER_TAB, CLOSED_LEDGER_TAB);
    if (!shut.ok && shut.failure !== "not-found") {
      const tabs = await listTabs(rest, token, current.id);
      if (!tabs.ok) return { status: "unknown" };
      if (tabs.value.some((tab) => tab.title === LEDGER_TAB)) {
        // Google may still be applying the rename, so the copy stays: a sheet that closes later must lead to it.
        return shut.failure === "network" || shut.failure === "unavailable"
          ? { status: "unknown" }
          : giveUp(problemOf(shut.failure));
      }
    }
  }
  const placed = await becomeMain(rest, token, id, identity, current?.id ?? null);
  if (!placed.ok) return { status: "unknown" };
  if (current !== null) await putAside(rest, token, identity, current.id, shelfId, request.day, request.held);
  return {
    status: "restored",
    workbook: { id, url: openUrl(id) },
    statements: checked.statements,
  };
}

/** Best effort: the restored sheet is newer, so it is the one found even if this fails. */
async function putAside(
  rest: RestClient,
  token: string,
  identity: WorkbookIdentity,
  id: string,
  shelfId: string,
  day: string,
  held: CheckedSheet | null,
): Promise<void> {
  const tag = backupTag(identity);
  const parents = await parentsOf(rest, token, id);
  const leaving =
    parents.ok && parents.value.length > 0 ? `&removeParents=${encodeURIComponent(parents.value.join(","))}` : "";
  await patchFile(
    rest,
    token,
    id,
    {
      name: `${identity.title} put aside ${day}`,
      appProperties: {
        [tag.key]: tag.value,
        [BACKUP_KEYS.kind]: "aside",
        ...(held === null
          ? {}
          : {
              [BACKUP_KEYS.checked]: "1",
              [BACKUP_KEYS.statements]: String(held.statements),
              [BACKUP_KEYS.last]: held.last ?? "",
            }),
      },
    },
    `&addParents=${encodeURIComponent(shelfId)}${leaving}`,
  );
}

/** The file that says it took the place of one that can no longer be opened. */
async function tookOver(
  rest: RestClient,
  token: string,
  identity: WorkbookIdentity,
  workbookId: string,
): Promise<string | null> {
  const tag = {
    key: identity.propertyKey,
    value: identity.propertyValue,
    mimeType: SPREADSHEET,
  };
  const files = await taggedFiles(rest, token, tag);
  return files.ok ? (files.value.findLast((file) => file.properties[TOOK_OVER] === workbookId)?.id ?? null) : null;
}

/**
 * The sheet that took the place of one that cannot be used, or null. A restore that was cut short after the old sheet was
 * closed is finished here: its copy had passed every check before anything was closed.
 */
export async function replacementOf(
  rest: RestClient,
  token: string,
  identity: WorkbookIdentity,
  workbookId: string,
): Promise<Workbook | null> {
  const own = await stateOf(rest, token, workbookId);
  const next = own === null ? await tookOver(rest, token, identity, workbookId) : own.properties[REPLACED_BY];
  if (typeof next !== "string" || next === workbookId) return null;
  // A pointer alone may be left from a restore that was given up, so an old copy must not take over from it.
  if (own !== null && !(await wasClosed(rest, token, workbookId))) return null;
  const found = await stateOf(rest, token, next);
  if (found === null || found.trashed) return null;
  const { properties } = found;
  const tag = properties[identity.propertyKey];
  if (tag === RESTORING) {
    if (properties[BACKUP_KEYS.checked] !== "1") return null;
    if (!(await becomeMain(rest, token, next, identity, workbookId)).ok) return null;
  } else if (tag !== identity.propertyValue && typeof properties[REPLACED_BY] !== "string") return null;
  return { id: next, url: openUrl(next) };
}
