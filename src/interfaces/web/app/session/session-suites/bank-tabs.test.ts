import { describe, expect, it } from "vitest";
import { OPENING, februarySheet, januarySheet } from "../../../../../../tests/fixtures/saved-months";
import { date, saved, world } from "../../../../../../tests/fixtures/session/session-test-support";
import { presentStatement } from "../../../../../adapters/fideuram/fideuram-presentation";
import { ensureWorkbook } from "../../../../../adapters/google/direct-ledger";
import type { RestClient } from "../../../../../adapters/google/rest";
import { LEDGER_TAB, VIEW_TAB } from "../../../../../adapters/google/sheets-layout";
import type { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import type { FakeTab } from "../../../../../adapters/google/synthetic/fake-google-model";
import { addBankTabs } from "../../../../../adapters/google/synthetic/older-sheet";
import type { RecordRequest } from "../../../../../applications/import/import-model";
import type { RawSheet } from "../../../../../core/statements/raw-sheet";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { interpretStatement } from "../interpret-statement";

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
const JANUARY = "Bank 2026-01-31";
const FEBRUARY = "Bank 2026-02-28";

const bankTabsOf = (google: FakeGoogle, id: string): string[] =>
  [...(google.workbooks.get(id)?.keys() ?? [])].filter((title) => title.startsWith("Bank "));

/** A sheet from before the archive, with two statements and a tab for each, opened by this version of the app. */
async function older() {
  const setup = world();
  await ensureWorkbook(setup.google.client, setup.google.token);
  const first = setup.make();
  await first.connect();
  await saved(first, january);
  await saved(first, february);
  await first.idle();
  const id = first.state.workbook?.id ?? "";
  await addBankTabs(setup.google, id, presentStatement);
  const session = setup.make();
  await session.refresh();
  await session.idle();
  const tab = (title: string): FakeTab => {
    const found = setup.google.tab(id, title);
    if (found === undefined) throw new Error(`There is no tab ${title}.`);
    return found;
  };
  return { ...setup, session, id, tab };
}

const REMOVE = { removeBankTabs: true } as const;
describe("a sheet without bank tabs", () => {
  it("stays without them through saves, connections and organizing, once there is an archive", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    await saved(session, january);
    await session.idle();
    const id = session.state.workbook?.id ?? "";
    const again = make();
    await again.connect();
    await again.idle();
    await saved(again, february);
    await again.idle();
    expect(await again.tidySheet()).toMatchObject({ status: "tidied", months: 0 });
    expect(bankTabsOf(google, id)).toEqual([]);
    expect(again.state).toMatchObject({ bankTabs: 0, organization: { status: "current" } });
  });
});

describe("the old bank tabs", () => {
  it("all stay, and are only counted, until the person ticks that they may go", async () => {
    const { google, session, id } = await older();
    expect(session.state.bankTabs).toBe(2);
    // Another read of the records says nothing about the tabs, so their number stays known.
    await session.refresh();
    expect(session.state.bankTabs).toBe(2);
    expect(await session.tidySheet()).not.toHaveProperty("bankTabs");
    expect(await session.tidySheet()).toMatchObject({ status: "tidied", months: 0 });
    expect(bankTabsOf(google, id)).toEqual([FEBRUARY, JANUARY]);
    expect(session.state.bankTabs).toBe(2);
  });

  it("go in one press, after the archive and a backup, and the history checks the same", async () => {
    const { google, session, id } = await older();
    const records = JSON.stringify(google.tab(id, LEDGER_TAB)?.rows);
    const before = await session.verifyHistory();
    expect(await session.tidySheet(REMOVE)).toMatchObject({
      status: "tidied",
      archive: { status: "kept", added: 2 },
      backup: { status: "kept", made: true },
      bankTabs: { status: "removed", removed: 2, kept: [] },
    });
    expect([...(google.workbooks.get(id)?.keys() ?? [])]).toEqual([VIEW_TAB, LEDGER_TAB]);
    expect(JSON.stringify(google.tab(id, LEDGER_TAB)?.rows)).toBe(records);
    expect(before).toMatchObject({ status: "checked", report: { matching: 2 } });
    expect(await session.verifyHistory()).toEqual(before);
    expect(session.state.bankTabs).toBe(0);
    // The backup made on the way still has them.
    const copy = [...google.files.values()].find((file) => file.appProperties["foliodash"] === "backup-v1");
    expect(bankTabsOf(google, copy?.id ?? "")).toHaveLength(2);
  });

  it.each<[string, (tab: FakeTab, other: FakeTab) => void]>([
    ["a changed value", (tab) => (tab.rows[2] = ["changed"])],
    ["a formula", (tab) => tab.rows.push(["=1+1"])],
    ["a note", (tab) => (tab.note = "Ask the bank")],
    ["a chart", (tab) => (tab.charts = 1)],
  ])("stay and are named with %s", async (_, change) => {
    const { google, session, id, tab } = await older();
    change(tab(JANUARY), tab(FEBRUARY));
    expect(await session.tidySheet(REMOVE)).toMatchObject({
      bankTabs: { status: "removed", removed: 1, kept: [JANUARY] },
    });
    expect(bankTabsOf(google, id)).toEqual([JANUARY]);
    expect(session.state.bankTabs).toBe(1);
  });

  it("stay while a tab of the person's own reads them", async () => {
    const { google, session, id, tab } = await older();
    google.workbooks.get(id)?.set("My sums", {
      ...tab(JANUARY),
      id: 5000,
      developerMetadata: [],
      rows: [[`='${JANUARY}'!B2`]],
    });
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { removed: 1, kept: [JANUARY] } });
    expect(google.tab(id, "My sums")?.rows).toEqual([[`='${JANUARY}'!B2`]]);
  });

  it("stay when the person renamed them, or no statement is behind them", async () => {
    const { google, session, id, tab } = await older();
    const tabs = google.workbooks.get(id);
    const own = tab(JANUARY);
    tabs?.delete(JANUARY);
    tabs?.set("January, for the accountant", own);
    tabs?.set("Bank 2020-01-31", { ...tab(FEBRUARY), id: 5000, developerMetadata: [] });
    const outcome = await session.tidySheet(REMOVE);
    if (outcome.status !== "tidied" || outcome.bankTabs?.status !== "removed") throw new Error("Nothing was removed.");
    expect(outcome.bankTabs.removed).toBe(1);
    expect([...outcome.bankTabs.kept].sort()).toEqual(["Bank 2020-01-31", "January, for the accountant"]);
  });

  it("stay when the page in the archive no longer says the same", async () => {
    const { google, session } = await older();
    await session.tidySheet();
    const archive = [...google.files.values()].find((file) => file.appProperties["foliodash"] === "statements-v1");
    const page = google.tab(archive?.id ?? "", JANUARY);
    if (page === undefined) throw new Error("setup failed");
    page.rows[2] = ["changed"];
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { removed: 1, kept: [JANUARY] } });
  });

  it("all stay while the archive cannot be made", async () => {
    const { google, session, id } = await older();
    await session.placeInFolder();
    await session.idle();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { status: "waiting", for: "archive" } });
    expect(bankTabsOf(google, id)).toHaveLength(2);
  });

  it("all stay while no backup can be made", async () => {
    const { google, session, id } = await older();
    google.faults.push({ match: /\/copy$/u, status: 403 });
    expect(await session.tidySheet(REMOVE)).toMatchObject({
      archive: { status: "kept" },
      bankTabs: { status: "waiting", for: "backup" },
    });
    expect(bankTabsOf(google, id)).toHaveLength(2);
  });

  it("are found gone when only the answer was lost, and nothing is sent twice", async () => {
    const { google, make, id } = await older();
    const line = losingRemoval(google, true);
    const session = make({ rest: line.rest });
    await session.refresh();
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { status: "removed", removed: 2, kept: [] } });
    expect(line.sent()).toBe(1);
    expect(bankTabsOf(google, id)).toEqual([]);
  });

  it("are not said to be gone when the request never arrived, and go the next time", async () => {
    const { google, make, id } = await older();
    const line = losingRemoval(google, false);
    const session = make({ rest: line.rest });
    await session.refresh();
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { status: "unknown", removed: 0 } });
    expect(line.sent()).toBe(1);
    expect(bankTabsOf(google, id)).toHaveLength(2);
    expect(await session.tidySheet(REMOVE)).toMatchObject({ bankTabs: { status: "removed", removed: 2 } });
  });

  it("are offered again when an older version of the app put them back", async () => {
    const { google, session, id, make } = await older();
    await session.tidySheet(REMOVE);
    await addBankTabs(google, id, presentStatement);
    const returning = make();
    await returning.refresh();
    await returning.idle();
    expect(returning.state.bankTabs).toBe(2);
    expect(await returning.tidySheet(REMOVE)).toMatchObject({ bankTabs: { status: "removed", removed: 2 } });
  });

  it("that are left follow a replaced statement, while no new one is added", async () => {
    const { google, id, make } = await older();
    const session = make({ allowDenseWrites: true });
    await session.refresh();
    await session.tidySheet();
    google.workbooks.get(id)?.delete(JANUARY);
    const before = JSON.stringify(google.tab(id, FEBRUARY)?.rows);
    const revised = await session.save.revise?.(
      { kind: "replace", of: february.date, ...february, ...month("2026-02-28", januarySheet(), february.commands) },
      "replace-1",
      session.state.ledger.revision,
    );
    expect(revised?.status).toBe("recorded");
    await session.idle();
    expect(bankTabsOf(google, id)).toEqual([FEBRUARY]);
    expect(JSON.stringify(google.tab(id, FEBRUARY)?.rows)).not.toBe(before);
  });
});

/** A connection that loses the answer of the first removal of bank tabs, whether or not Google applied it. */
function losingRemoval(google: FakeGoogle, applied: boolean): { readonly rest: RestClient; sent(): number } {
  let sent = 0;
  return {
    sent: () => sent,
    rest: async (request) => {
      const requests = request.body?.includes('"deleteSheet"') === true ? request.body : "";
      // The archive drops its empty first tab in the batch that adds its pages; a removal of bank tabs only deletes.
      if (requests === "" || requests.includes('"addSheet"') || requests.includes('"updateCells"') || ++sent > 1)
        return google.client(request);
      if (applied) await google.client(request);
      throw new Error("connection lost");
    },
  };
}
