import { describe, expect, it } from "vitest";
import { FakeGoogle, MY_DRIVE } from "../../../../tests/fixtures/fake-google";
import { DRIVE_FOLDER, FOLDER_TAG } from "../../../../tests/fixtures/fake-google-model";
import { ensureWorkbook } from "../direct-ledger";
import type { RestClient } from "../rest";
import { placeWorkbook, readFolderPlace } from "./drive-folder";

const IDENTITY = { title: "FolioDash", propertyKey: "foliodash" };

async function existing(): Promise<{ google: FakeGoogle; id: string }> {
  const google = new FakeGoogle();
  const ready = await ensureWorkbook(google.client, google.token);
  if (ready.status !== "ready") throw new Error("setup failed");
  return { google, id: ready.workbook.id };
}
const folders = (google: FakeGoogle) => google.folders();
const place = (google: FakeGoogle, id: string, chosen?: string, rest: RestClient = google.client) =>
  placeWorkbook(rest, google.token, id, IDENTITY, chosen);
const addFolder = (google: FakeGoogle) =>
  google.client({
    method: "POST",
    url: "https://www.googleapis.com/drive/v3/files",
    headers: { Authorization: `Bearer ${google.token}` },
    body: JSON.stringify({ name: "FolioDash", mimeType: DRIVE_FOLDER, appProperties: FOLDER_TAG }),
  });

describe("the FolioDash folder", () => {
  it("makes one folder and moves the same file into it, leaving its records alone", async () => {
    const { google, id } = await existing();
    const records = JSON.stringify([...(google.workbooks.get(id) ?? [])]);
    expect(await readFolderPlace(google.client, google.token, id, IDENTITY)).toEqual({
      ok: true,
      value: { status: "none" },
    });
    expect((await place(google, id)).status).toBe("placed");
    expect(folders(google)).toHaveLength(1);
    expect(google.files.get(id)?.parents).toEqual([folders(google)[0]?.id]);
    expect(JSON.stringify([...(google.workbooks.get(id) ?? [])])).toBe(records);
    // An app that knows nothing of the folder still finds the same spreadsheet.
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({ created: false, workbook: { id } });
  });

  it("changes nothing when it is asked again", async () => {
    const { google, id } = await existing();
    await place(google, id);
    const before = google.callsMatching(/^(POST|PATCH) /u).length;
    expect((await place(google, id)).status).toBe("placed");
    expect(google.callsMatching(/^(POST|PATCH) /u)).toHaveLength(before);
  });

  it("continues after the folder was made and the move failed", async () => {
    const { google, id } = await existing();
    google.faults.push({ match: /^PATCH \/drive\/v3\/files\/workbook/u, status: 403 });
    expect(await place(google, id)).toEqual({ status: "failed", failure: "forbidden", uncertain: false });
    expect(google.files.get(id)?.parents ?? [MY_DRIVE]).toEqual([MY_DRIVE]);
    expect((await place(google, id)).status).toBe("placed");
    expect(folders(google)).toHaveLength(1);
  });

  it("settles a lost answer by looking, without making a second folder", async () => {
    const { google, id } = await existing();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, network: true, applyFirst: true });
    google.faults.push({ match: /^PATCH \/drive\/v3\/files\/workbook/u, network: true, applyFirst: true });
    expect((await place(google, id)).status).toBe("placed");
    expect(folders(google)).toHaveLength(1);
  });

  it("says a lost answer is unknown when Google cannot be asked either", async () => {
    const { google, id } = await existing();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, network: true });
    expect(await place(google, id)).toMatchObject({ status: "failed", uncertain: true });
    expect(google.callsMatching(/^POST \/drive\/v3\/files$/u)).toHaveLength(1);
  });

  it("ends with one folder when two devices make one at the same moment", async () => {
    const { google, id } = await existing();
    // The other device's folder appears after this one looked and just before it makes its own.
    const racing: RestClient = async (request) => {
      if (request.method === "POST" && request.url.includes("/drive/v3/files")) await addFolder(google);
      return google.client(request);
    };
    expect((await place(google, id, undefined, racing)).status).toBe("placed");
    expect(folders(google)).toHaveLength(1);
    expect(google.files.get(id)?.parents).toEqual([folders(google)[0]?.id]);
  });

  it("never guesses between two folders, and uses the one the person names", async () => {
    const { google, id } = await existing();
    await addFolder(google);
    await addFolder(google);
    const asked = await place(google, id);
    expect(asked.status).toBe("several");
    expect(google.callsMatching(/^PATCH \/drive\/v3\/files\/workbook/u)).toHaveLength(1); // its tag, when it was made
    const second = folders(google)[1]?.id ?? "";
    expect((await place(google, id, second)).status).toBe("placed");
    expect(google.files.get(id)?.parents).toEqual([second]);
    // Settled for good: the folder around the sheet is the right one.
    expect(await readFolderPlace(google.client, google.token, id, IDENTITY)).toMatchObject({
      value: { status: "inside", folder: { id: second } },
    });
  });

  it("offers the folder there is to a sheet that is outside it, and never uses one from the trash", async () => {
    const { google, id } = await existing();
    await addFolder(google);
    expect(await readFolderPlace(google.client, google.token, id, IDENTITY)).toMatchObject({
      value: { status: "outside" },
    });
    for (const folder of folders(google)) folder.trashed = true;
    expect(await readFolderPlace(google.client, google.token, id, IDENTITY)).toMatchObject({
      value: { status: "none" },
    });
  });

  it("refuses an answer it does not understand and writes nothing", async () => {
    const { google, id } = await existing();
    const odd: RestClient = (request) =>
      request.method === "GET" && request.url.includes("?q=")
        ? Promise.resolve({ status: 200, json: () => Promise.resolve({ files: [{ id: 7 }] }) })
        : google.client(request);
    expect(await place(google, id, undefined, odd)).toEqual({
      status: "failed",
      failure: "unexpected",
      uncertain: false,
    });
    expect(folders(google)).toHaveLength(0);
  });
});
