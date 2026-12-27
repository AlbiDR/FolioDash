import { describe, expect, it } from "vitest";
import { FakeGoogle } from "../synthetic/fake-google";
import type { RestClient } from "../rest";
import {
  type ArchivePage,
  type StatementArchive,
  ensureArchive,
  findArchive,
  writeArchivePages,
} from "./statement-archive";
import { findWorkbook } from "../google-workbook";

const IDENTITY = { title: "FolioDash", propertyKey: "foliodash" };
const FOLDER = "folder-of-tests";
const CREATE = /^POST \/drive\/v3\/files$/u;

const page = (day: number, mark = `save-${String(day)}`, value: string | number = day): ArchivePage => ({
  title: `Bank 2026-01-${String(day).padStart(2, "0")}`,
  grid: {
    widths: [80, 80],
    cells: [
      [
        { value: "Synthetic", format: null, emphasis: null },
        { value, format: null, emphasis: null },
      ],
    ],
  },
  legacyGrids: [],
  mark,
});
const pages = (count: number): ArchivePage[] => Array.from({ length: count }, (_, index) => page(index + 1));

async function opened(google: FakeGoogle, rest: RestClient = google.client): Promise<StatementArchive> {
  const made = await ensureArchive(rest, google.token, IDENTITY, FOLDER);
  if (made.status !== "ready") throw new Error(`setup failed: ${made.failure}`);
  return made.archive;
}
const write = (
  google: FakeGoogle,
  archive: StatementArchive,
  list: readonly ArchivePage[],
  done = (): void => undefined,
) => writeArchivePages(google.client, google.token, archive, list, { alive: () => true, done });
const sheets = (google: FakeGoogle) => [...google.files.values()].filter((file) => !file.trashed);

describe("the statement archive", () => {
  it("is made once, named, tagged and placed in one request, and is never taken for the portfolio", async () => {
    const google = new FakeGoogle();
    const { id } = await opened(google);
    expect((await opened(google)).id).toBe(id);
    expect(google.callsMatching(CREATE)).toHaveLength(1);
    expect(google.files.get(id)).toMatchObject({
      name: "FolioDash statements",
      appProperties: { foliodash: "statements-v1" },
      parents: [FOLDER],
    });
    expect(await findWorkbook(google.client, google.token)).toEqual({ ok: true, value: null });
  });

  it("writes one page for each statement, newest first, and leaves no empty tab of Google's behind", async () => {
    const google = new FakeGoogle();
    const archive = await opened(google);
    expect(await write(google, archive, pages(3))).toEqual({ ok: true, value: true });
    expect([...(google.workbooks.get(archive.id)?.keys() ?? [])]).toEqual([
      "Bank 2026-01-03",
      "Bank 2026-01-02",
      "Bank 2026-01-01",
    ]);
    expect((await opened(google)).pages.get("Bank 2026-01-02")).toEqual({ title: "Bank 2026-01-02", mark: "save-2" });
  });

  it("keeps the first tab when somebody wrote in it", async () => {
    const google = new FakeGoogle();
    const archive = await opened(google);
    google.tab(archive.id, "Foglio1")?.rows.push(["A note"]);
    await write(google, archive, pages(1));
    expect(google.tab(archive.id, "Foglio1")?.rows).toEqual([["A note"]]);
  });

  it("renews a replaced statement in its own tab, also after the person renamed it", async () => {
    const google = new FakeGoogle();
    await write(google, await opened(google), pages(2));
    const { id } = await opened(google);
    const tabs = google.workbooks.get(id);
    const own = tabs?.get("Bank 2026-01-02");
    if (tabs === undefined || own === undefined) throw new Error("setup failed");
    tabs.delete("Bank 2026-01-02");
    tabs.set("My January", own);
    expect(await write(google, await opened(google), [page(2, "save-again", 999)])).toEqual({ ok: true, value: true });
    expect(tabs.size).toBe(2);
    expect(google.tab(id, "My January")?.rows).toEqual([["Synthetic", 999]]);
    expect((await opened(google)).pages.get("Bank 2026-01-02")).toEqual({ title: "My January", mark: "save-again" });
  });

  it("stops at the first group that fails and tells which groups were kept", async () => {
    const google = new FakeGoogle();
    const archive = await opened(google);
    let kept = 0;
    let batches = 0;
    const rest: RestClient = (request) => {
      if (request.url.endsWith(":batchUpdate") && ++batches === 2)
        google.faults.push({ match: /:batchUpdate$/u, status: 403 });
      return google.client(request);
    };
    const written = await writeArchivePages(rest, google.token, archive, pages(25), {
      alive: () => true,
      done: (group) => (kept += group.length),
    });
    expect(written).toMatchObject({ ok: false, failure: "forbidden" });
    expect(kept).toBe(20);
    expect((await opened(google)).pages.size).toBe(20);
  });

  it("does not count a page that reads back differently", async () => {
    const google = new FakeGoogle();
    const archive = await opened(google);
    const rest: RestClient = async (request) => {
      const answer = await google.client(request);
      if (request.url.endsWith(":batchUpdate")) google.tab(archive.id, "Bank 2026-01-01")?.rows.push(["Somebody else"]);
      return answer;
    };
    const done: string[] = [];
    const written = await writeArchivePages(rest, google.token, archive, pages(1), {
      alive: () => true,
      done: (group) => done.push(...group.map((each) => each.title)),
    });
    expect(written.ok).toBe(false);
    expect(done).toEqual([]);
  });

  it("sends nothing once the account changed", async () => {
    const google = new FakeGoogle();
    const archive = await opened(google);
    const before = google.batches.length;
    await writeArchivePages(google.client, google.token, archive, pages(1), {
      alive: () => false,
      done: () => undefined,
    });
    expect(google.batches).toHaveLength(before);
  });

  it("settles a lost answer by looking, and two devices keep the older of two", async () => {
    const google = new FakeGoogle();
    google.faults.push({ match: CREATE, network: true, applyFirst: true });
    const { id } = await opened(google);
    expect(sheets(google)).toHaveLength(1);

    // Another device looked before the first archive was there, and only then makes its own.
    let searches = 0;
    const late: RestClient = async (request) => {
      const answer = await google.client(request);
      return request.method === "GET" && request.url.includes("/files?q=") && ++searches === 1
        ? { status: 200, json: () => Promise.resolve({ files: [] }) }
        : answer;
    };
    expect((await opened(google, late)).id).toBe(id);
    expect(sheets(google).map((file) => file.id)).toEqual([id]);
  });

  it("says when a refused creation wrote nothing", async () => {
    const google = new FakeGoogle();
    google.faults.push({ match: CREATE, status: 403 });
    expect(await ensureArchive(google.client, google.token, IDENTITY, FOLDER)).toEqual({
      status: "failed",
      failure: "forbidden",
      uncertain: false,
    });
    expect(await findArchive(google.client, google.token, IDENTITY)).toEqual({ ok: true, value: null });
  });
});
