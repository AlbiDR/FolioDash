import { describe, expect, it } from "vitest";
import { february, january, saved, world } from "../../../../../../tests/fixtures/session/session-test-support";
import type { Session } from "../session";

const count = (session: Session): number => session.state.ledger.snapshots.length;
const idOf = (session: Session): string => {
  const { workbook } = session.state;
  if (workbook === null) throw new Error("No spreadsheet is connected.");
  return workbook.id;
};

/** Two devices of one account that each remember a spreadsheet of their own: two statements in the first, one in the second. */
async function twoSheets() {
  const one = world();
  const first = one.make();
  await first.connect();
  await saved(first, january);
  await saved(first, february);
  await first.idle();
  const file = one.google.files.get(idOf(first));
  if (file === undefined) throw new Error("The first spreadsheet has no file.");
  // The second device's search misses the first spreadsheet, so it makes another.
  file.trashed = true;
  const two = world({ google: one.google });
  const second = two.make();
  await second.connect();
  await saved(second, january);
  await second.idle();
  file.trashed = false;
  return { google: one.google, first, second, one, two, file };
}

describe("another portfolio spreadsheet in the same account", () => {
  it("is found by both devices, with what it holds, while each sync still passes", async () => {
    const { first, second } = await twoSheets();
    expect(await first.refresh()).toMatchObject({ status: "connected", statements: 2 });
    expect(await second.refresh()).toMatchObject({ status: "connected", statements: 1 });
    await first.idle();
    await second.idle();
    expect(first.state.sheets).toMatchObject({
      inTrash: false,
      others: [{ workbook: { id: idOf(second) }, holds: { statements: [january.date], expenseDays: 0 } }],
    });
    expect(second.state.sheets).toMatchObject({
      inTrash: false,
      others: [{ workbook: { id: idOf(first) }, holds: { statements: [january.date, february.date] } }],
    });
  });

  it("is not reported when there is only one, the archive and the backups included", async () => {
    const { make } = world();
    const session = make();
    await session.connect();
    await saved(session, january);
    await session.idle();
    await session.refresh();
    await session.idle();
    expect(session.state.sheets).toEqual({ inTrash: false, others: [] });
  });

  it("can be used instead: the two trade places, a reload keeps the choice and neither is written to", async () => {
    const { google, first, second, two } = await twoSheets();
    await second.refresh();
    await second.idle();
    const [chosen, left] = [idOf(first), idOf(second)];
    const before = google.calls.length;
    expect(await second.useSheet(chosen)).toEqual({ status: "using", statements: 2 });
    expect(google.calls.slice(before).filter((call) => !call.startsWith("GET"))).toEqual([]);
    expect([idOf(second), count(second)]).toEqual([chosen, 2]);
    expect(second.state.sheets?.others).toMatchObject([
      { workbook: { id: left }, holds: { statements: [january.date] } },
    ]);
    await second.idle();
    const reopened = two.make();
    expect([idOf(reopened), count(reopened)]).toEqual([chosen, 2]);
    expect(await reopened.refresh()).toMatchObject({ status: "connected", statements: 2 });
  });

  it("changes nothing on the device when it can no longer be read", async () => {
    const { google, first, second } = await twoSheets();
    await second.refresh();
    await second.idle();
    const own = idOf(second);
    google.faults.push({ match: /values/u, network: true });
    expect(await second.useSheet(idOf(first))).toEqual({ status: "failed", failure: "network" });
    google.faults.length = 0;
    google.deleteWorkbook(idOf(first));
    expect(await second.useSheet(idOf(first))).toEqual({ status: "failed", failure: "unreadable" });
    expect([idOf(second), count(second), second.state.sheet]).toEqual([own, 1, "ok"]);
  });

  it("is never used unless the last look found it", async () => {
    const { second } = await twoSheets();
    await second.refresh();
    await second.idle();
    expect(await second.useSheet("someone-elses-sheet")).toEqual({ status: "superseded" });
  });

  it("is no longer reported once it is in the trash, and the device that uses it is told", async () => {
    const { google, first, second } = await twoSheets();
    await first.refresh();
    await second.refresh();
    await first.idle();
    await second.idle();
    const file = google.files.get(idOf(second));
    if (file !== undefined) file.trashed = true;
    await first.refresh();
    await second.refresh();
    await first.idle();
    await second.idle();
    expect(first.state.sheets).toEqual({ inTrash: false, others: [] });
    expect(second.state.sheets).toMatchObject({ inTrash: true, others: [{ workbook: { id: idOf(first) } }] });
  });

  it("says nothing new when the look gets no answer", async () => {
    const { google, first } = await twoSheets();
    await first.refresh();
    await first.idle();
    const known = first.state.sheets;
    await first.refresh();
    google.faults.push({ match: /drive\/v3\/files\?/u, network: true });
    await first.idle();
    google.faults.length = 0;
    expect(first.state.sheets).toEqual(known);
  });
});
