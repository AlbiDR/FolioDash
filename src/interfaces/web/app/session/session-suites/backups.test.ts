import { describe, expect, it } from "vitest";
import { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import { ensureWorkbook } from "../../../../../adapters/google/direct-ledger";
import { LEDGER_TAB } from "../../../../../adapters/google/sheets-layout";
import { parseExpenseAmounts } from "../../../../../core/expenses/work-expenses";
import { DAY } from "../../../../../applications/session/backup-model";
import { createExpenseCache } from "../../../../../adapters/browser/storage/expense-cache";
import {
  date,
  february,
  january,
  keep,
  memory,
  saved,
  statement,
  world,
} from "../../../../../../tests/fixtures/session/session-test-support";
import type { Session } from "../session";

const COPY = /^POST \/drive\/v3\/files\/[^/]+\/copy$/u;
const tagged = (google: FakeGoogle, value: string) =>
  [...google.files.values()].filter((file) => file.appProperties["foliodash"] === value && !file.trashed);
const rows = (google: FakeGoogle, id: string | undefined, tab = LEDGER_TAB) => google.tab(id ?? "", tab)?.rows;
const march = {
  date: date("2026-03-31"),
  statement: statement(1200),
  commands: [keep],
};
const listed = (session: Session) => {
  const place = session.state.backups;
  return place?.status === "kept" ? place.backups : [];
};

/** A new portfolio with one statement and its first backup, on a clock the test moves. */
async function kept() {
  const setup = world();
  setup.google.now = () => setup.log.clock;
  const session = setup.make({ allowDenseWrites: true });
  await session.connect();
  await saved(session, january);
  await session.idle();
  const id = session.state.workbook?.id ?? "";
  const later = async (days: number): Promise<void> => {
    setup.log.clock += days * DAY;
    await session.refresh();
    await session.idle();
  };
  return { ...setup, session, id, later };
}

const remove = (session: Session, of = january.date) =>
  session.save.revise?.({ kind: "remove", of }, session.save.newCommandId(), session.state.ledger.revision);

describe("backups that are made by themselves", () => {
  it("begin with a new portfolio's first statement and follow once a week, only when something changed", async () => {
    const { google, session, id, later } = await kept();
    const [first] = tagged(google, "backup-v1");
    expect(listed(session)).toMatchObject([{ kind: "regular", statements: 1, last: january.date }]);
    expect(rows(google, first?.id)).toEqual(rows(google, id));
    expect(google.folders().find((folder) => folder.name === "Backups")?.id).toBe(first?.parents?.[0]);
    await later(8);
    expect(tagged(google, "backup-v1")).toHaveLength(1);
    await saved(session, february);
    await session.idle();
    await later(1);
    expect(listed(session)).toMatchObject([{ statements: 2, last: february.date }, { statements: 1 }]);
    await saved(session, march);
    await later(1);
    expect(tagged(google, "backup-v1")).toHaveLength(2);
  });

  it("never start for an older portfolio until the person organizes", async () => {
    const setup = world();
    await ensureWorkbook(setup.google.client, setup.google.token);
    const session = setup.make({ allowDenseWrites: true });
    await session.connect();
    await saved(session, january);
    await saved(session, february);
    await session.idle();
    expect((await remove(session, february.date))?.status).toBe("recorded");
    await session.idle();
    expect(setup.google.callsMatching(COPY)).toEqual([]);
    expect(session.state.backups).toEqual({ status: "none" });
    expect(await session.tidySheet()).toMatchObject({
      backup: { status: "kept", made: true },
    });
    expect(tagged(setup.google, "backup-v1")).toHaveLength(1);
  });

  it("are never opened as the sheet, by this version or by one that looks for the name", async () => {
    const { google, id } = await kept();
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({
      workbook: { id },
    });
    const main = google.files.get(id);
    if (main === undefined) throw new Error("setup failed");
    main.appProperties = {};
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({
      workbook: { id },
    });
    google.deleteWorkbook(id);
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({
      created: true,
    });
  });

  it("follow the person's choice on every device, and can be turned off", async () => {
    const { google, session, make, later } = await kept();
    expect(await session.chooseBackups({ every: "off", keep: 4 })).toBe(true);
    await saved(session, february);
    await later(60);
    expect(listed(session)).toHaveLength(1);
    const other = make();
    await other.connect();
    await other.checkBackups();
    expect(other.state.backups).toMatchObject({
      settings: { every: "off", keep: 4 },
    });
    google.faults.push({ match: /^PATCH/u, status: 500 });
    expect(await session.chooseBackups({ every: "week", keep: 12 })).toBe(false);
    expect(session.state.backups).toMatchObject({
      settings: { every: "off", keep: 4 },
    });
  });

  it("put the oldest in the trash only after a newer one passed", async () => {
    const { google, session, later } = await kept();
    await session.chooseBackups({ every: "week", keep: 4 });
    for (let month = 2; month <= 5; month++) {
      const day = date(`2026-0${String(month)}-28`);
      await saved(session, {
        date: day,
        statement: statement(1000 + month),
        commands: [keep],
      });
      await later(8);
    }
    expect(listed(session).map((entry) => entry.statements)).toEqual([5, 4, 3, 2]);
    await saved(session, {
      date: date("2026-06-28"),
      statement: statement(1500),
      commands: [keep],
    });
    google.faults.push({ match: COPY, status: 403 });
    await later(8);
    expect(session.state.backups).toMatchObject({ problem: "refused" });
    expect(tagged(google, "backup-v1")).toHaveLength(4);
    expect(await session.backUp()).toEqual({ status: "kept", made: true });
    expect(listed(session).map((entry) => entry.statements)).toEqual([6, 5, 4, 3]);
    expect(session.state.backups).not.toHaveProperty("problem");
  });

  it("find a copy whose answer was lost, and never count one that was not checked", async () => {
    const { google, session, later } = await kept();
    await saved(session, february);
    google.faults.push({ match: COPY, network: true, applyFirst: true });
    await later(8);
    expect(listed(session)).toHaveLength(2);
    expect(tagged(google, "backup-v1")).toHaveLength(2);
    await saved(session, march);
    google.faults.push({
      match: /^GET \/v4\/spreadsheets\/sheet-[^/]+\/values/u,
      status: 500,
    });
    await later(8);
    expect(listed(session)).toHaveLength(2);
    expect(tagged(google, "backup-v1")).toHaveLength(3);
    await later(1);
    expect(listed(session)).toHaveLength(3);
    expect(tagged(google, "backup-v1")).toHaveLength(3);
  });
});

describe("a backup before a change that is hard to undo", () => {
  it("holds what the change takes away", async () => {
    const { google, session } = await kept();
    await saved(session, february);
    expect((await remove(session, february.date))?.status).toBe("recorded");
    expect(listed(session)[0]).toMatchObject({ kind: "before", statements: 2 });
    const copies = google.callsMatching(COPY).length;
    expect(session.state.ledger.snapshots).toHaveLength(1);
    expect((await session.save.revise?.({ kind: "undo" }, "undo-1", session.state.ledger.revision))?.status).toBe(
      "recorded",
    );
    expect(google.callsMatching(COPY)).toHaveLength(copies);
  });

  it("holds the change back once when it cannot be made, and lets the person go on", async () => {
    const { google, session, id } = await kept();
    await saved(session, february);
    const before = rows(google, id);
    google.faults.push({ match: COPY, status: 403 });
    const held = await remove(session, february.date);
    expect(held).toMatchObject({
      status: "not-saved",
      message: expect.stringContaining("backup") as string,
    });
    expect(rows(google, id)).toEqual(before);
    google.faults.push({ match: COPY, status: 403 });
    expect((await remove(session, february.date))?.status).toBe("recorded");
  });
});

describe("restoring a backup", () => {
  /** January in the backup, February only in the sheet. */
  async function ahead() {
    const setup = await kept();
    await saved(setup.session, february);
    const backup = listed(setup.session)[0]?.id ?? "";
    return { ...setup, backup, good: rows(setup.google, backup) };
  }

  it("puts back exactly what the backup holds, keeps the sheet it replaces, and can go back to that one", async () => {
    const { google, session, id, backup, good } = await ahead();
    const ledger = session.state.ledger;
    expect(await session.restoreBackup(backup)).toEqual({
      status: "restored",
      statements: 1,
    });
    const next = session.state.workbook?.id ?? "";
    expect(next).not.toBe(id);
    expect(rows(google, next)).toEqual(good);
    expect(rows(google, backup)).toEqual(good);
    expect(session.state.ledger.snapshots.map((entry) => entry.date)).toEqual([january.date]);
    expect(google.files.get(next)?.parents).toEqual([google.folders().find(({ name }) => name === "FolioDash")?.id]);
    expect(await ensureWorkbook(google.client, google.token)).toMatchObject({
      workbook: { id: next },
    });
    const aside = listed(session).find((entry) => entry.kind === "aside");
    expect(aside).toMatchObject({ id, statements: 2 });
    expect(await session.restoreBackup(id)).toEqual({
      status: "restored",
      statements: 2,
    });
    expect(session.state.ledger).toEqual(ledger);
    expect((await saved(session, march)).status).toBe("recorded");
  });

  it("restores a deleted sheet and a damaged one", async () => {
    const lost = await ahead();
    lost.google.deleteWorkbook(lost.id);
    await lost.session.refresh();
    expect(lost.session.state.sheet).toBe("missing");
    expect(await lost.session.restoreBackup(lost.backup)).toMatchObject({
      status: "restored",
    });
    expect(rows(lost.google, lost.session.state.workbook?.id)).toEqual(lost.good);
    expect(lost.session.state.sheet).toBe("ok");

    const hurt = await ahead();
    const ledger = hurt.google.tab(hurt.id, LEDGER_TAB);
    if (ledger?.rows[1] === undefined) throw new Error("setup failed");
    ledger.rows[1][3] = "broken";
    await hurt.session.refresh();
    expect(hurt.session.state.sheet).toBe("damaged");
    expect(await hurt.session.restoreBackup(hurt.backup)).toMatchObject({
      status: "restored",
    });
    expect(rows(hurt.google, hurt.session.state.workbook?.id)).toEqual(hurt.good);
    // The damaged sheet stays in the folder, and is never offered as a backup.
    expect(hurt.google.files.get(hurt.id)).toMatchObject({
      trashed: false,
      name: expect.stringContaining("put aside") as string,
    });
    expect(listed(hurt.session).map((entry) => entry.id)).not.toContain(hurt.id);
  });

  it.each([false, true])("leads another device to the restored sheet (the old one deleted: %s)", async (gone) => {
    const { google, session, id, backup } = await ahead();
    const other = world({ google }).make();
    await other.connect();
    await other.idle();
    await session.restoreBackup(backup);
    if (gone) google.deleteWorkbook(id);
    expect((await saved(other, march)).status).not.toBe("recorded");
    await other.refresh();
    expect(other.state.workbook?.id).toBe(session.state.workbook?.id);
    expect(other.state).toMatchObject({ sheet: "ok" });
    expect(other.state.ledger).toEqual(session.state.ledger);
  });

  it("takes no expense in a sheet that was replaced, and carries an unanswered one along", async () => {
    const { google, session, id, backup } = await ahead();
    const amounts = parseExpenseAmounts([100, 500, 100, null, null]);
    if (amounts === null) throw new Error("setup failed");
    const day = (text: string) => ({
      date: date(text),
      amounts,
      expectedRevision: null,
    });
    await session.expenses.refresh();
    expect((await session.expenses.save(day("2023-11-13"))).status).toBe("saved");
    const other = world({ google }).make({
      expenseCache: createExpenseCache(memory),
    });
    await other.connect();
    await other.idle();
    await other.expenses.refresh();
    google.faults.push({ match: /:append$/u, network: true });
    expect((await other.expenses.save(day("2023-11-14"))).status).toBe("unknown");
    await session.idle();
    expect(await session.restoreBackup(backup)).toMatchObject({
      status: "restored",
    });
    const closed = JSON.stringify([...(google.workbooks.get(id) ?? [])].map(([title, tab]) => [title, tab.rows]));
    await other.expenses.checkPending();
    await other.refresh();
    await other.idle();
    expect(other.state.workbook?.id).toBe(session.state.workbook?.id);
    expect(other.expenses.state).toMatchObject({ pending: true, commands: [] });
    expect((await other.expenses.discardPending()).status).toBe("discarded");
    expect(JSON.stringify([...(google.workbooks.get(id) ?? [])].map(([title, tab]) => [title, tab.rows]))).toBe(closed);
  });

  it("changes nothing when the copy fails its checks", async () => {
    const { google, session, id, backup } = await ahead();
    const stored = google.tab(backup, LEDGER_TAB);
    if (stored?.rows[1] === undefined) throw new Error("setup failed");
    stored.rows[1][3] = "broken";
    const before = rows(google, id);
    expect(await session.restoreBackup(backup)).toEqual({
      status: "failed",
      problem: "damaged",
    });
    expect(session.state.workbook?.id).toBe(id);
    expect(rows(google, id)).toEqual(before);
    expect(tagged(google, "restoring-v1")).toEqual([]);
    expect(await session.restoreBackup("somebody-elses-file")).toEqual({
      status: "failed",
      problem: "refused",
    });
  });

  it.each([
    ["closing the old sheet, applied", /^POST \/v4\/spreadsheets\/workbook-[^/]+:batchUpdate$/u, true, "restored"],
    ["closing the old sheet, not applied", /^POST \/v4\/spreadsheets\/workbook-[^/]+:batchUpdate$/u, false, "unknown"],
    ["marking the copy as checked", /^PATCH \/drive\/v3\/files\/sheet-[^/]+$/u, true, "failed"],
  ])("never ends between two sheets when an answer is lost: %s", async (_name, match, applyFirst, expected) => {
    const { google, session, id, backup } = await ahead();
    await session.idle();
    google.faults.push({ match, network: true, applyFirst });
    const { status } = await session.restoreBackup(backup);
    await session.refresh();
    expect(session.state.sheet).toBe("ok");
    if (expected === "restored") expect(session.state.ledger.snapshots).toHaveLength(1);
    else expect(session.state.workbook?.id).toBe(id);
    expect(status).toBe(expected);
  });

  it.each([false, true])(
    "finishes when the answer to the last step was lost (Google applied it: %s)",
    async (applied) => {
      const { google, session, id, backup } = await ahead();
      await session.idle();
      // The copy is marked as checked first; the second change to it makes it the sheet.
      let patches = 0;
      const cut = world({ google, store: memory() });
      const device = cut.make({
        rest: (request) => {
          if (request.method === "PATCH" && /files\/sheet-/u.test(request.url) && ++patches === 2) {
            if (applied) void google.client(request);
            return Promise.reject(new Error("offline"));
          }
          return google.client(request);
        },
      });
      await device.connect();
      await device.idle();
      patches = 0;
      // Looking again right away is enough: the closed sheet leads to its replacement.
      expect((await device.restoreBackup(backup)).status).toBe("restored");
      expect(google.tab(id, LEDGER_TAB)).toBeUndefined();
      await session.refresh();
      expect(session.state).toMatchObject({ sheet: "ok" });
      expect(session.state.ledger.snapshots).toHaveLength(1);
      expect(await ensureWorkbook(google.client, google.token)).toMatchObject({
        workbook: session.state.workbook,
      });
    },
  );

  it("never follows a pointer left by a restore that was refused, however long after", async () => {
    const { google, session, id, backup } = await ahead();
    // The copy's own tab may be renamed; closing the sheet in use is what Google refuses.
    google.faults.push({
      match: new RegExp(`${id}:batchUpdate$`, "u"),
      status: 403,
    });
    expect((await session.restoreBackup(backup)).status).toBe("failed");
    await session.refresh();
    expect(session.state).toMatchObject({ sheet: "ok", workbook: { id } });
    const held = session.state.ledger.snapshots.length;
    // Much later the records tab goes missing, which is when the app looks for a replacement.
    google.workbooks.get(id)?.delete(LEDGER_TAB);
    await session.refresh();
    expect(session.state).toMatchObject({ workbook: { id } });
    expect(session.state.sheet).not.toBe("ok");
    expect(session.state.ledger.snapshots).toHaveLength(held);
    expect(tagged(google, "ledger-v1").map((file) => file.id)).toEqual([id]);
  });

  it("waits for a save nobody has an answer for", async () => {
    const { google, session, id, backup } = await ahead();
    const amounts = parseExpenseAmounts([100, 500, 100, null, null]);
    if (amounts === null) throw new Error("setup failed");
    await session.expenses.refresh();
    await session.expenses.save({
      date: date("2023-11-13"),
      amounts,
      expectedRevision: null,
    });
    google.faults.push({ match: /:append$/u, network: true });
    await session.expenses.save({
      date: date("2023-11-14"),
      amounts,
      expectedRevision: null,
    });
    expect(session.expenses.state.pending).toBe(true);
    expect(await session.restoreBackup(backup)).toEqual({
      status: "unresolved-save",
    });
    expect(session.state.workbook?.id).toBe(id);
  });
});
