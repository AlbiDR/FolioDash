import type { DriveFolder, FolderPlace } from "../../../applications/session/folder-model";
import { asRecord } from "../../../core/values/record";
import { type RestClient, type RestFailure, type RestResult, callRest, wroteNothing } from "../rest";
import { DRIVE, fail } from "./sheets-api";
import { type FileTag, type TaggedFile, makeTaggedFile, taggedFiles } from "./tagged-files";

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

const folderTag = (identity: FolderIdentity): FileTag => ({
  key: identity.propertyKey,
  value: FOLDER_PROPERTY_VALUE,
  mimeType: FOLDER_TYPE,
});

const folderOf = ({ id, createdTime }: TaggedFile): DriveFolder => ({
  id,
  url: `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`,
  createdTime,
});

async function taggedFolders(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
): Promise<RestResult<readonly DriveFolder[]>> {
  const files = await taggedFiles(rest, token, folderTag(identity));
  return files.ok ? { ok: true, value: files.value.map(folderOf) } : files;
}

export async function parentsOf(
  rest: RestClient,
  token: string,
  fileId: string,
): Promise<RestResult<readonly string[]>> {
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
      const made = await makeTaggedFile(rest, token, folderTag(identity), identity.title);
      if (made.status !== "made") return made;
      folder = folderOf(made.file);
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
