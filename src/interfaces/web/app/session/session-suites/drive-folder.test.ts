import { describe, expect, it } from "vitest";
import { MY_DRIVE } from "../../../../../adapters/google/synthetic/fake-google";
import { february, january, saved, world } from "../../../../../../tests/fixtures/session/session-test-support";
import { LEDGER_TAB, VIEW_TAB } from "../../../../../adapters/google/sheets-layout";
import { ensureWorkbook } from "../../../../../adapters/google/direct-ledger";

/** A portfolio from before the folder: one sheet in My Drive, with a statement in it. */
async function older() {
  const setup = world();
  await ensureWorkbook(setup.google.client, setup.google.token);
  const session = setup.make();
  await session.connect();
  await saved(session, january);
  await session.idle();
  return { ...setup, session, id: session.state.workbook?.id ?? "" };
}

describe("the folder in a session", () => {
  it("puts a new spreadsheet in the folder by itself", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    await session.idle();
    expect(session.state.folder?.status).toBe("inside");
    expect(google.files.get(session.state.workbook?.id ?? "")?.parents?.[0]).toMatch(/^folder-/u);
  });

  it("still connects a new portfolio when the folder cannot be made, and offers it later", async () => {
    const { google, make } = world();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    const session = make();
    expect((await session.connect()).status).toBe("connected");
    await session.idle();
    await session.checkFolder();
    expect(session.state.folder?.status).toBe("none");
  });

  it("looks again by itself when it was asked during a move that failed", async () => {
    const { google, make } = world();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    const session = make();
    await session.connect();
    await session.checkFolder();
    expect(session.state.folder?.status).toBe("none");
  });

  it("never moves an existing portfolio until the person asks", async () => {
    const { google, session, id } = await older();
    await session.refresh();
    await session.checkFolder();
    expect(session.state.folder?.status).toBe("none");
    expect(google.files.get(id)?.parents ?? [MY_DRIVE]).toEqual([MY_DRIVE]);
  });

  it("moves an existing portfolio on request; saving, other devices and older layouts go on as before", async () => {
    const { google, make, session, id } = await older();
    const { url } = session.state.workbook ?? { url: "" };
    const ledger = JSON.stringify(session.state.ledger);
    expect(await session.placeInFolder()).toEqual({ status: "placed", moved: true });
    expect(session.state.workbook).toEqual({ id, url });
    await session.refresh();
    expect(JSON.stringify(session.state.ledger)).toBe(ledger);
    expect(session.state.folder?.status).toBe("inside");
    const other = make();
    await other.connect();
    expect(other.state.workbook?.id).toBe(id);
    expect(google.workbooks.size).toBe(1);
  });

  it("does the move when the person organizes, and never in the automatic upkeep", async () => {
    const { google, session, id } = await older();
    await saved(session, february);
    await session.idle();
    expect(google.files.get(id)?.parents ?? [MY_DRIVE]).toEqual([MY_DRIVE]);
    expect(await session.tidySheet()).toMatchObject({ status: "tidied", folder: { status: "placed", moved: true } });
    expect(await session.tidySheet()).toMatchObject({ status: "tidied", folder: { status: "placed", moved: false } });
    expect(google.folders().map((folder) => folder.name)).toEqual(["FolioDash", "Backups"]);
  });

  it("restores a tag that failed when the sheet was made, so a renamed sheet is still found", async () => {
    const { google, make } = world();
    google.faults.push({ match: /^PATCH \/drive\/v3\/files\/workbook/u, status: 500 });
    const session = make();
    await session.connect();
    await session.idle();
    const id = session.state.workbook?.id ?? "";
    expect(google.files.get(id)?.appProperties).toEqual({});
    expect((await session.tidySheet()).status).toBe("tidied");
    const file = google.files.get(id);
    if (file === undefined) throw new Error("setup failed");
    google.files.set(id, { ...file, name: "Renamed by the person" });
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({ created: false, workbook: { id } });
  });

  it("hides a records tab again that someone made visible", async () => {
    const { google, session, id } = await older();
    const records = google.tab(id, LEDGER_TAB);
    if (records === undefined) throw new Error("setup failed");
    records.hidden = false;
    await session.tidySheet();
    expect(google.tab(id, LEDGER_TAB)?.hidden).toBe(true);
    expect(google.tab(id, VIEW_TAB)?.hidden).toBe(false);
  });

  it("still organizes when the move is refused", async () => {
    const { google, session } = await older();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    expect(await session.tidySheet()).toMatchObject({
      status: "tidied",
      folder: { status: "failed", failure: "forbidden" },
    });
    expect(session.state.organization?.status).toBe("current");
  });

  it("runs once for two presses", async () => {
    const { google, session } = await older();
    await Promise.all([session.placeInFolder(), session.placeInFolder()]);
    expect(google.callsMatching(/^POST \/drive\/v3\/files$/u)).toHaveLength(1);
  });

  it("drops the answer when the device is forgotten meanwhile", async () => {
    const { session } = await older();
    const moving = session.placeInFolder();
    session.forget();
    expect(await moving).toEqual({ status: "superseded" });
    expect(session.state.folder).toBeUndefined();
    expect(await session.placeInFolder()).toEqual({ status: "superseded" });
  });

  it("reports an unknown and a refused move for what they are", async () => {
    const { google, session } = await older();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, network: true });
    expect(await session.placeInFolder()).toEqual({ status: "unknown" });
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    expect(await session.placeInFolder()).toEqual({ status: "failed", failure: "forbidden" });
    expect(session.state.sheet).toBe("ok");
  });
});
