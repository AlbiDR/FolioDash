import { asRecord } from "../../../core/values/record";
import { type RestClient, type RestFailure, type RestResult, callRest, wroteNothing } from "../rest";
import { DRIVE, fail } from "./sheets-api";

/** A Drive file the app made and finds again by its hidden tag, wherever the person moves it and whatever they call it. */
export interface TaggedFile {
  readonly id: string;
  /** When Google says it was made, as an ISO timestamp. */
  readonly createdTime: string;
  /** The hidden properties of the file, its tag among them. */
  readonly properties: Readonly<Record<string, string>>;
}

/** What marks one kind of file. An older app looks for the workbook's own value, so it never opens another kind. */
export interface FileTag {
  readonly key: string;
  readonly value: string;
  readonly mimeType: string;
}

export type MadeFile =
  | { readonly status: "made"; readonly file: TaggedFile }
  | {
      readonly status: "failed";
      readonly failure: RestFailure;
      /** Whether Google may have applied a change whose answer was lost. */
      readonly uncertain: boolean;
    };

function fileOf(value: unknown): TaggedFile | null {
  const file = asRecord(value);
  const id = file?.["id"];
  const createdTime = file?.["createdTime"];
  const properties = Object.fromEntries(
    Object.entries(asRecord(file?.["appProperties"]) ?? {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  return typeof id === "string" && typeof createdTime === "string" ? { id, createdTime, properties } : null;
}

/** Every file with the tag that is not in the trash, oldest first and in one order on every device. */
export async function taggedFiles(
  rest: RestClient,
  token: string,
  tag: FileTag,
): Promise<RestResult<readonly TaggedFile[]>> {
  const query = `appProperties has { key='${tag.key}' and value='${tag.value}' } and mimeType='${tag.mimeType}' and trashed=false`;
  const url = `${DRIVE}?q=${encodeURIComponent(query)}&fields=${encodeURIComponent("files(id,createdTime,appProperties)")}&orderBy=createdTime&pageSize=100&spaces=drive`;
  const answer = await callRest(rest, token, { method: "GET", url });
  if (!answer.ok) return answer;
  const files = asRecord(answer.value)?.["files"];
  if (!Array.isArray(files)) return fail("unexpected");
  const found = files.map(fileOf);
  if (found.some((file) => file === null)) return fail("unexpected");
  return {
    ok: true,
    value: (found as TaggedFile[]).toSorted((left, right) =>
      `${left.createdTime} ${left.id}` < `${right.createdTime} ${right.id}` ? -1 : 1,
    ),
  };
}

/**
 * Makes a tagged file, then looks again. Two devices can both find none and both make one: each then keeps the oldest, and
 * the later one puts its own, made a moment ago and still empty, in the trash. A lost answer is settled by looking, never
 * by asking again.
 */
export async function makeTaggedFile(
  rest: RestClient,
  token: string,
  tag: FileTag,
  name: string,
  parent?: string,
): Promise<MadeFile> {
  const created = await callRest(rest, token, {
    method: "POST",
    url: `${DRIVE}?fields=${encodeURIComponent("id,createdTime,appProperties")}`,
    body: {
      name,
      mimeType: tag.mimeType,
      appProperties: { [tag.key]: tag.value },
      ...(parent === undefined ? {} : { parents: [parent] }),
    },
  });
  if (!created.ok && wroteNothing(created.failure))
    return { status: "failed", failure: created.failure, uncertain: false };
  const own = created.ok ? fileOf(created.value) : null;
  const seen = await taggedFiles(rest, token, tag);
  // Google's search can lag behind a file just made, so its own answer counts too.
  const oldest = seen.ok ? (seen.value[0] ?? own) : own;
  if (oldest === null)
    return { status: "failed", failure: created.ok ? "unexpected" : created.failure, uncertain: true };
  if (own !== null && oldest.id !== own.id)
    await callRest(rest, token, {
      method: "PATCH",
      url: `${DRIVE}/${encodeURIComponent(own.id)}?fields=id`,
      body: { trashed: true },
    });
  return { status: "made", file: oldest };
}
