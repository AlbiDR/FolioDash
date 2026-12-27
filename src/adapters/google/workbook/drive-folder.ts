import type { DriveFolder, FolderPlace } from "../../../applications/session/folder-model";
import { asRecord } from "../../../core/values/record";
import { type RestClient, type RestFailure, type RestResult, callRest, wroteNothing } from "../rest";
import { DRIVE, fail } from "./sheets-api";

const FOLDER_TYPE = "application/vnd.google-apps.folder";
/** The tag's value beside the workbook's own. An older app looks for the workbook's value, so it never opens a folder. */
const FOLDER_PROPERTY_VALUE = "folder-v1";

/** Which folder is FolioDash's: the name it is given, and the tag it is found by after the person renames or moves it. */
export interface FolderIdentity {
  readonly title: string;
  readonly propertyKey: string;
}

export type PlaceResult =
  | { readonly status: "placed"; readonly folder: DriveFolder; readonly moved: boolean }
  /** More than one folder carries the tag and the workbook is in none of them, so the person chooses. */
  | { readonly status: "several"; readonly folders: readonly DriveFolder[] }
  | {
      readonly status: "failed";
      readonly failure: RestFailure;
      /** Whether Google may have applied a change whose answer was lost. */
      readonly uncertain: boolean;
    };

type MadeFolder =
  { readonly status: "made"; readonly folder: DriveFolder } | Extract<PlaceResult, { status: "failed" }>;

function folderOf(value: unknown): DriveFolder | null {
  const file = asRecord(value);
  const id = file?.["id"];
  const createdTime = file?.["createdTime"];
  if (typeof id !== "string" || typeof createdTime !== "string") return null;
  return { id, url: `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`, createdTime };
}

/** Every folder with the tag that is not in the trash, oldest first and in one order on every device. */
async function taggedFolders(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
): Promise<RestResult<readonly DriveFolder[]>> {
  const query = `appProperties has { key='${identity.propertyKey}' and value='${FOLDER_PROPERTY_VALUE}' } and mimeType='${FOLDER_TYPE}' and trashed=false`;
  const url = `${DRIVE}?q=${encodeURIComponent(query)}&fields=${encodeURIComponent("files(id,createdTime)")}&orderBy=createdTime&pageSize=20&spaces=drive`;
  const answer = await callRest(rest, token, { method: "GET", url });
  if (!answer.ok) return answer;
  const files = asRecord(answer.value)?.["files"];
  if (!Array.isArray(files)) return fail("unexpected");
  const folders = files.map(folderOf);
  if (folders.some((folder) => folder === null)) return fail("unexpected");
  return {
    ok: true,
    value: (folders as DriveFolder[]).toSorted((left, right) =>
      `${left.createdTime} ${left.id}` < `${right.createdTime} ${right.id}` ? -1 : 1,
    ),
  };
}

async function parentsOf(rest: RestClient, token: string, fileId: string): Promise<RestResult<readonly string[]>> {
  const url = `${DRIVE}/${encodeURIComponent(fileId)}?fields=parents`;
  const answer = await callRest(rest, token, { method: "GET", url });
  if (!answer.ok) return answer;
  // Google leaves the field out of a file that is in no folder the app may see.
  const parents = asRecord(answer.value)?.["parents"] ?? [];
  if (!Array.isArray(parents) || parents.some((parent) => typeof parent !== "string")) return fail("unexpected");
  return { ok: true, value: parents as string[] };
}

/** Where the workbook is, seen from the tagged folders. It reads only. */
export async function readFolderPlace(
  rest: RestClient,
  token: string,
  workbookId: string,
  identity: FolderIdentity,
): Promise<RestResult<FolderPlace>> {
  const [folders, parents] = await Promise.all([
    taggedFolders(rest, token, identity),
    parentsOf(rest, token, workbookId),
  ]);
  if (!folders.ok) return folders;
  if (!parents.ok) return parents;
  // The folder that holds the workbook is the right one, however many others there are.
  const around = folders.value.find((folder) => parents.value.includes(folder.id));
  if (around !== undefined) return { ok: true, value: { status: "inside", folder: around } };
  const [only, ...others] = folders.value;
  if (only === undefined) return { ok: true, value: { status: "none" } };
  return {
    ok: true,
    value: others.length === 0 ? { status: "outside", folder: only } : { status: "several", folders: folders.value },
  };
}

/**
 * Makes the folder, then looks again. Two devices can both find none and both make one: each then keeps the oldest, and
 * the later one puts its own, made a moment ago and still empty, in the trash. A lost answer is settled by looking, never
 * by asking again.
 */
async function createFolder(rest: RestClient, token: string, identity: FolderIdentity): Promise<MadeFolder> {
  const created = await callRest(rest, token, {
    method: "POST",
    url: `${DRIVE}?fields=${encodeURIComponent("id,createdTime")}`,
    body: {
      name: identity.title,
      mimeType: FOLDER_TYPE,
      appProperties: { [identity.propertyKey]: FOLDER_PROPERTY_VALUE },
    },
  });
  if (!created.ok && wroteNothing(created.failure))
    return { status: "failed", failure: created.failure, uncertain: false };
  const own = created.ok ? folderOf(created.value) : null;
  const seen = await taggedFolders(rest, token, identity);
  // Google's search can lag behind a folder just made, so its own answer counts too.
  const oldest = seen.ok ? (seen.value[0] ?? own) : own;
  if (oldest === null)
    return { status: "failed", failure: created.ok ? "unexpected" : created.failure, uncertain: true };
  if (own !== null && oldest.id !== own.id)
    await callRest(rest, token, {
      method: "PATCH",
      url: `${DRIVE}/${encodeURIComponent(own.id)}?fields=id`,
      body: { trashed: true },
    });
  return { status: "made", folder: oldest };
}

/**
 * Puts the workbook in the FolioDash folder, making the folder first when there is none. The workbook stays the same
 * file with the same link; only its place changes. Every call begins by looking, so a run that was cut short continues,
 * and a repeated one changes nothing. `chosen` is the person's answer when there are several folders.
 */
export async function placeWorkbook(
  rest: RestClient,
  token: string,
  workbookId: string,
  identity: FolderIdentity,
  chosen?: string,
): Promise<PlaceResult> {
  const place = await readFolderPlace(rest, token, workbookId, identity);
  if (!place.ok) return { status: "failed", failure: place.failure, uncertain: false };
  let folder: DriveFolder;
  switch (place.value.status) {
    case "inside":
      return { status: "placed", folder: place.value.folder, moved: false };
    case "outside":
      ({ folder } = place.value);
      break;
    case "several": {
      const { folders } = place.value;
      const answer = folders.find((candidate) => candidate.id === chosen);
      if (answer === undefined) return { status: "several", folders };
      folder = answer;
      break;
    }
    case "none": {
      const made = await createFolder(rest, token, identity);
      if (made.status !== "made") return made;
      ({ folder } = made);
      break;
    }
  }
  return moveInto(rest, token, workbookId, folder);
}

async function moveInto(
  rest: RestClient,
  token: string,
  workbookId: string,
  folder: DriveFolder,
): Promise<PlaceResult> {
  const before = await parentsOf(rest, token, workbookId);
  if (!before.ok) return { status: "failed", failure: before.failure, uncertain: false };
  const leaving = before.value.filter((parent) => parent !== folder.id);
  const away = leaving.length === 0 ? "" : `&removeParents=${encodeURIComponent(leaving.join(","))}`;
  const moved = await callRest(rest, token, {
    method: "PATCH",
    url: `${DRIVE}/${encodeURIComponent(workbookId)}?addParents=${encodeURIComponent(folder.id)}${away}&fields=id`,
    body: {},
  });
  if (!moved.ok && wroteNothing(moved.failure)) return { status: "failed", failure: moved.failure, uncertain: false };
  // Looked at after every move, so "in the folder" is something Google said and not something assumed.
  const after = await parentsOf(rest, token, workbookId);
  if (after.ok && after.value.includes(folder.id)) return { status: "placed", folder, moved: true };
  const failure = !moved.ok ? moved.failure : after.ok ? "unexpected" : after.failure;
  return { status: "failed", failure, uncertain: !after.ok };
}
