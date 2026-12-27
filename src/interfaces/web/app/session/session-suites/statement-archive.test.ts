import { describe, expect, it } from "vitest";
import { OPENING, februarySheet, januarySheet } from "../../../../../../tests/fixtures/saved-months";
import { date, saved, world } from "../../../../../../tests/fixtures/session/session-test-support";
import type { RecordRequest } from "../../../../../applications/import/import-model";
import type { RawSheet } from "../../../../../core/statements/raw-sheet";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { interpretStatement } from "../interpret-statement";
import type { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import { ensureWorkbook } from "../../../../../adapters/google/direct-ledger";

/** A month as an import saves it, with the bank statement it came from. */
function month(day: string, sheet: RawSheet, commands: RecordRequest["commands"]): RecordRequest {
  const read = interpretStatement(sheet);
  if (!read.ok) throw new Error("setup failed");
  return { date: date(day), statement: read.statement, commands, source: { sheetName: "S", sheet } };
}
const january = month("2026-01-31", januarySheet(), OPENING);
const february = month(
  "2026-02-28",
  februarySheet(),
  OPENING.map(({ isin }) => ({ isin, action: "Keep", moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, comment: "" })),
);

const ARCHIVE = /^POST \/v4\/spreadsheets\/sheet-[^/]+:batchUpdate$/u;
const archiveOf = (google: FakeGoogle) =>
  [...google.files.values()].find((file) => file.appProperties["foliodash"] === "statements-v1" && !file.trashed);
const pagesOf = (google: FakeGoogle): string[] => [
  ...(google.workbooks.get(archiveOf(google)?.id ?? "")?.keys() ?? []),
];

/** A portfolio that already had a statement when this version of the app first opened it. */
async function existing() {
  const setup = world();
  await ensureWorkbook(setup.google.client, setup.google.token);
  const first = setup.make();
  await first.connect();
  await saved(first, january);
  await first.idle();
  const session = setup.make();
  await session.refresh();
  await session.idle();
  return { ...setup, session };
}

describe("the statement archive in a session", () => {
  it("comes with a new portfolio's first statement, and every later save adds its page", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    await session.idle();
    expect(archiveOf(google)).toBeUndefined();
    await saved(session, january);
    await session.idle();
    expect(pagesOf(google)).toEqual(["Bank 2026-01-31"]);
    expect(archiveOf(google)?.parents).toEqual([google.folders()[0]?.id]);
    await saved(session, february);
    await session.idle();
    expect(pagesOf(google)).toEqual(["Bank 2026-02-28", "Bank 2026-01-31"]);
    expect(session.state.archive).toMatchObject({ status: "ready", statements: 2, waiting: 0 });
  });

  it("is never made for an existing portfolio until the person organizes", async () => {
    const { google, session } = await existing();
    expect(archiveOf(google)).toBeUndefined();
    expect(session.state.archive).toEqual({ status: "none", statements: 1 });
    await saved(session, february);
    await session.idle();
    expect(archiveOf(google)).toBeUndefined();
    expect(await session.tidySheet()).toMatchObject({
      status: "tidied",
      archive: { status: "kept", statements: 2, added: 2 },
    });
    expect(await session.tidySheet()).toMatchObject({ archive: { status: "kept", statements: 2, added: 0 } });
    expect(pagesOf(google)).toEqual(["Bank 2026-02-28", "Bank 2026-01-31"]);
  });

  it("leaves a save alone when the page cannot be written, says it waits and adds it later", async () => {
    const { google, session } = await existing();
    await session.tidySheet();
    google.faults.push({ match: ARCHIVE, status: 500 });
    expect((await saved(session, february)).status).toBe("recorded");
    await session.idle();
    expect(session.state.archive).toMatchObject({ status: "ready", waiting: 1 });
    expect(session.state.sheet).toBe("ok");
    await session.refresh();
    await session.idle();
    expect(session.state.archive).toMatchObject({ waiting: 0 });
    expect(pagesOf(google)).toHaveLength(2);
  });

  it("does not write a page twice when only the answer was lost", async () => {
    const { google, session } = await existing();
    await session.tidySheet();
    google.faults.push({ match: ARCHIVE, network: true, applyFirst: true });
    await saved(session, february);
    await session.idle();
    const written = google.callsMatching(ARCHIVE).length;
    await session.refresh();
    await session.idle();
    expect(google.callsMatching(ARCHIVE)).toHaveLength(written);
    expect(session.state.archive).toMatchObject({ waiting: 0 });
  });

  it("asks Google nothing more about an archive that is complete", async () => {
    const { google, session } = await existing();
    await session.tidySheet();
    await session.idle();
    const asked = google.callsMatching(/spreadsheets\/sheet-/u).length;
    await session.refresh();
    await session.idle();
    expect(google.callsMatching(/spreadsheets\/sheet-/u)).toHaveLength(asked);
  });

  it("renews the page of a replaced statement", async () => {
    const { google, make } = world();
    const session = make({ allowDenseWrites: true });
    await session.connect();
    await saved(session, january);
    await session.idle();
    const before = JSON.stringify(google.tab(archiveOf(google)?.id ?? "", "Bank 2026-01-31")?.rows);
    const revised = await session.save.revise?.(
      { kind: "replace", of: january.date, ...month("2026-01-31", februarySheet(), OPENING) },
      "replace-1",
      session.state.ledger.revision,
    );
    expect(revised?.status).toBe("recorded");
    await session.idle();
    expect(pagesOf(google)).toEqual(["Bank 2026-01-31"]);
    expect(JSON.stringify(google.tab(archiveOf(google)?.id ?? "", "Bank 2026-01-31")?.rows)).not.toBe(before);
  });

  it("builds a deleted archive again from the record when the person organizes", async () => {
    const { google, session } = await existing();
    await session.tidySheet();
    const lost = archiveOf(google);
    if (lost === undefined) throw new Error("setup failed");
    google.deleteWorkbook(lost.id);
    expect(await session.tidySheet()).toMatchObject({ archive: { status: "kept", added: 1 } });
    expect(archiveOf(google)?.id).not.toBe(lost.id);
    expect(pagesOf(google)).toEqual(["Bank 2026-01-31"]);
  });

  it("still organizes when the archive is refused, and the portfolio does not notice", async () => {
    const { google, session } = await existing();
    await session.placeInFolder();
    await session.idle();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    expect(await session.tidySheet()).toMatchObject({
      status: "tidied",
      folder: { status: "placed" },
      archive: { status: "failed", failure: "forbidden" },
    });
    expect(session.state.sheet).toBe("ok");
    expect(await session.verifyHistory()).toMatchObject({ status: "checked" });
  });

  it("forgets the archive with the device", async () => {
    const { session } = await existing();
    await session.tidySheet();
    session.forget();
    expect(session.state.archive).toBeUndefined();
  });
});
