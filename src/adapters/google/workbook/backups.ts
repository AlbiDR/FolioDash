import {
  type Backup,
  type BackupKind,
  type BackupProblem,
  type BackupSettings,
  BACKUP_KEEPS,
  DEFAULT_BACKUP_SETTINGS,
} from "../../../applications/session/backup-model";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { asRecord } from "../../../core/values/record";
import { type IsoDate, parseIsoDate } from "../../../core/values/iso-date";
import { readExpenses } from "../direct-expenses";
import { readDirect } from "../direct-ledger";
import { type RestClient, type RestFailure, type RestResult, callRest, wroteNothing } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";
import type { FolderIdentity } from "./drive-folder";
import { DRIVE, SHEETS, fail, quotedRange } from "./sheets-api";
import { listTabs } from "./tabs";
import { type FileTag, type TaggedFile, makeTaggedFile, taggedFiles } from "./tagged-files";

const SPREADSHEET = "application/vnd.google-apps.spreadsheet";
/** A copy that was never checked belongs to a run that was cut short, unless it is this young: another device may be at it. */
const UNCHECKED_FOR = 3_600_000;

const folderTag = (identity: FolderIdentity): FileTag => ({
  key: identity.propertyKey,
  value: "backups-v1",
  mimeType: "application/vnd.google-apps.folder",
});
export const backupTag = (identity: FolderIdentity): FileTag => ({
  key: identity.propertyKey,
  value: "backup-v1",
  mimeType: SPREADSHEET,
});

/** The hidden properties a backup carries beside its tag. */
export const BACKUP_KEYS = {
  run: "foliodash.run",
  kind: "foliodash.kind",
  digest: "foliodash.digest",
  statements: "foliodash.statements",
  last: "foliodash.last",
  checked: "foliodash.checked",
} as const;
const SETTING_KEYS = { every: "foliodash.every", keep: "foliodash.keep" } as const;

/** The Backups folder, what was chosen for it, and every checked backup, newest first. */
export interface BackupShelf {
  readonly folderId: string;
  readonly settings: BackupSettings;
  readonly backups: readonly (Backup & { readonly digest: string })[];
  /** Copies a run that was cut short left unchecked. */
  readonly unfinished: readonly string[];
}

function settingsOf(folder: TaggedFile): BackupSettings {
  const every = folder.properties[SETTING_KEYS.every];
  const keep = BACKUP_KEEPS.find((choice) => String(choice) === folder.properties[SETTING_KEYS.keep]);
  return {
    every: every === "month" || every === "off" || every === "week" ? every : DEFAULT_BACKUP_SETTINGS.every,
    keep: keep ?? DEFAULT_BACKUP_SETTINGS.keep,
  };
}

const KINDS: readonly BackupKind[] = ["regular", "before", "aside"];

function backupOf(file: TaggedFile): BackupShelf["backups"][number] | null {
  const { properties } = file;
  const kind = KINDS.find((each) => each === properties[BACKUP_KEYS.kind]);
  const made = Date.parse(file.createdTime);
  const statements = Number(properties[BACKUP_KEYS.statements] ?? "x");
  if (kind === undefined || Number.isNaN(made) || !Number.isSafeInteger(statements)) return null;
  if (properties[BACKUP_KEYS.checked] !== "1") return null;
  const last = parseIsoDate(properties[BACKUP_KEYS.last] ?? "");
  return { id: file.id, made, kind, statements, last, digest: properties[BACKUP_KEYS.digest] ?? "" };
}

/** What there is, or null when no place for backups was made. It reads only. */
export async function readShelf(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  now: number,
): Promise<RestResult<BackupShelf | null>> {
  const [folders, files] = await Promise.all([
    taggedFiles(rest, token, folderTag(identity)),
    taggedFiles(rest, token, backupTag(identity)),
  ]);
  if (!folders.ok) return folders;
  if (!files.ok) return files;
  const [folder] = folders.value;
  if (folder === undefined) return { ok: true, value: null };
  const unfinished = files.value.filter(
    ({ properties, createdTime }) =>
      // A sheet a restore put aside may have been damaged, which is why it is not checked. It is never cleaned up.
      properties[BACKUP_KEYS.checked] !== "1" &&
      properties[BACKUP_KEYS.kind] !== "aside" &&
      now - Date.parse(createdTime) > UNCHECKED_FOR,
  );
  return {
    ok: true,
    value: {
      folderId: folder.id,
      settings: settingsOf(folder),
      backups: files.value.flatMap((file) => backupOf(file) ?? []).toSorted((left, right) => right.made - left.made),
      unfinished: unfinished.map((file) => file.id),
    },
  };
}

/** The Backups folder, made inside the FolioDash folder when there is none. */
export async function ensureShelf(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  folderId: string,
  now: number,
): Promise<RestResult<BackupShelf>> {
  const seen = await readShelf(rest, token, identity, now);
  if (!seen.ok) return seen;
  if (seen.value !== null) return { ok: true, value: seen.value };
  const made = await makeTaggedFile(rest, token, folderTag(identity), "Backups", folderId);
  if (made.status === "failed") return fail(made.failure);
  return {
    ok: true,
    value: { folderId: made.file.id, settings: settingsOf(made.file), backups: [], unfinished: [] },
  };
}

/** Kept on the folder itself, so every device follows the same choice. */
export function writeBackupSettings(
  rest: RestClient,
  token: string,
  folderId: string,
  settings: BackupSettings,
): Promise<RestResult<unknown>> {
  return patchFile(rest, token, folderId, {
    appProperties: { [SETTING_KEYS.every]: settings.every, [SETTING_KEYS.keep]: String(settings.keep) },
  });
}

export function patchFile(
  rest: RestClient,
  token: string,
  id: string,
  body: unknown,
  query = "",
): Promise<RestResult<unknown>> {
  return callRest(rest, token, { method: "PATCH", url: `${DRIVE}/${encodeURIComponent(id)}?fields=id${query}`, body });
}

export function trashFile(rest: RestClient, token: string, id: string): Promise<RestResult<unknown>> {
  return patchFile(rest, token, id, { trashed: true });
}

/** The rows of every hidden record tab, in one order: portfolio, work expenses, checkpoints. */
type Records = readonly (readonly unknown[])[];

export async function readRecords(
  rest: RestClient,
  token: string,
  id: string,
  ledger = LEDGER_TAB,
): Promise<RestResult<Records>> {
  const tabs = await listTabs(rest, token, id);
  if (!tabs.ok) return tabs;
  const wanted = [
    tabs.value.find((tab) => tab.title === ledger),
    tabs.value.find((tab) => tab.expenseRecords),
    tabs.value.find((tab) => tab.checkpointRecords),
  ];
  const present = wanted.filter((tab) => tab !== undefined);
  if (wanted[0] === undefined) return fail("not-found");
  const ranges = present.map((tab) => `ranges=${encodeURIComponent(quotedRange(tab.title))}`).join("&");
  const answer = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(id)}/values:batchGet?${ranges}`,
  });
  if (!answer.ok) return answer;
  const found = asRecord(answer.value)?.["valueRanges"];
  if (!Array.isArray(found) || found.length !== present.length) return fail("unexpected");
  return {
    ok: true,
    value: wanted.map((tab) => {
      const values = tab === undefined ? [] : asRecord(found[present.indexOf(tab)])?.["values"];
      return Array.isArray(values) ? (values as unknown[]) : [];
    }),
  };
}

const digestOf = (records: Records): string => sha256Hex(canonicalJson(records));

/** Records are only ever appended, so a copy is whole when it begins with every row that was there before it was made. */
function holds(copy: Records, before: Records): boolean {
  return before.every((rows, tab) => canonicalJson(copy[tab]?.slice(0, rows.length) ?? null) === canonicalJson(rows));
}

/** What a sheet holds, once its records passed their own checks. */
export interface CheckedSheet {
  readonly statements: number;
  readonly last: IsoDate | null;
}

/** Reads a sheet's portfolio and expense records and runs their checks. */
export async function checkSheet(rest: RestClient, token: string, id: string): Promise<CheckedSheet | BackupProblem> {
  const [portfolio, expenses] = await Promise.all([readDirect(rest, token, id, true), readExpenses(rest, token, id)]);
  if (portfolio.status === "call-failed") return problemOf(portfolio.failure);
  if (expenses.status === "unavailable") return "unreachable";
  if (portfolio.status !== "ok" || expenses.status === "damaged") return "damaged";
  return { statements: portfolio.state.snapshots.length, last: portfolio.state.snapshots.at(-1)?.date ?? null };
}

export function problemOf(failure: RestFailure): BackupProblem {
  if (failure === "network" || failure === "unavailable") return "unreachable";
  return failure === "unexpected" ? "unconfirmed" : "refused";
}

/** Copies a file in Drive. The name, the tag and the place go in the same request, so a copy is never taken for its original. */
export async function copyFile(
  rest: RestClient,
  token: string,
  source: string,
  copy: {
    readonly name: string;
    readonly tag: FileTag;
    readonly run: string;
    readonly parent: string;
    readonly properties?: Readonly<Record<string, string>>;
  },
): Promise<RestResult<string>> {
  const made = await callRest(rest, token, {
    method: "POST",
    url: `${DRIVE}/${encodeURIComponent(source)}/copy?fields=id`,
    body: {
      name: copy.name,
      parents: [copy.parent],
      appProperties: { ...copy.properties, [copy.tag.key]: copy.tag.value, [BACKUP_KEYS.run]: copy.run },
    },
  });
  if (!made.ok && wroteNothing(made.failure)) return made;
  const id = made.ok ? asRecord(made.value)?.["id"] : null;
  if (typeof id === "string") return { ok: true, value: id };
  // The answer was lost: the copy is looked for by its run and never asked for again.
  const files = await taggedFiles(rest, token, copy.tag);
  const own = files.ok ? files.value.find((file) => file.properties[BACKUP_KEYS.run] === copy.run) : undefined;
  return own === undefined ? fail(made.ok ? "unexpected" : made.failure) : { ok: true, value: own.id };
}

export type MadeBackup =
  | { readonly status: "made" | "same"; readonly shelf: BackupShelf }
  | { readonly status: "failed"; readonly problem: BackupProblem };

/**
 * Makes one backup: reads the records, copies the file, reads the copy and compares, and only then marks it as checked.
 * When the newest backup already holds these very records, nothing is copied.
 */
export async function makeBackup(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  workbookId: string,
  shelf: BackupShelf,
  options: { readonly kind: "regular" | "before"; readonly run: string; readonly day: string; readonly now: number },
): Promise<MadeBackup> {
  const failed = (problem: BackupProblem): MadeBackup => ({ status: "failed", problem });
  const before = await readRecords(rest, token, workbookId);
  if (!before.ok) return failed(problemOf(before.failure));
  if (shelf.backups.find((entry) => entry.kind !== "aside")?.digest === digestOf(before.value))
    return { status: "same", shelf };
  const copied = await copyFile(rest, token, workbookId, {
    name: `${identity.title} backup ${options.day}`,
    tag: backupTag(identity),
    run: options.run,
    parent: shelf.folderId,
    properties: { [BACKUP_KEYS.kind]: options.kind },
  });
  if (!copied.ok) return failed(problemOf(copied.failure));
  const id = copied.value;
  const [records, checked] = await Promise.all([readRecords(rest, token, id), checkSheet(rest, token, id)]);
  if (!records.ok) return failed(problemOf(records.failure));
  if (typeof checked === "string") return failed(checked);
  if (!holds(records.value, before.value)) return failed("unconfirmed");
  const digest = digestOf(records.value);
  const marked = await patchFile(rest, token, id, {
    appProperties: {
      [BACKUP_KEYS.checked]: "1",
      [BACKUP_KEYS.digest]: digest,
      [BACKUP_KEYS.statements]: String(checked.statements),
      [BACKUP_KEYS.last]: checked.last ?? "",
    },
  });
  if (!marked.ok) return failed(problemOf(marked.failure));
  const { statements, last } = checked;
  const own = { id, made: options.now, kind: options.kind, statements, last, digest };
  return { status: "made", shelf: { ...shelf, backups: [own, ...shelf.backups] } };
}
