import { describe, expect, it } from "vitest";
import {
  ISIN,
  date,
  first,
  readyWorkbook,
  second,
  setup,
} from "../../../../tests/fixtures/google-adapters/direct-ledger-support";
import type { RawSheet } from "../../../core/statements/raw-sheet";
import type { StatementChange } from "../../../applications/import/import-model";
import { commitDirect, readAllDirect, readDirect, reviseDirect } from "../direct-ledger";
import { LEDGER_TAB } from "../sheets-layout";

const drop = (of: string): StatementChange => ({ kind: "remove", of: date(of) });

const bankSheet: RawSheet = { date1904: false, rows: [[{ kind: "text", text: "Synthetic bank statement" }]] };
const withSheet = <T>(request: T) => ({ ...request, source: { sheetName: "Synthetic", sheet: bankSheet } });

async function savedTwice(attach: <T>(request: T) => T = (request) => request) {
  const world = setup();
  const { google, deps, token } = world;
  const workbook = await readyWorkbook(google);
  const opening = await commitDirect(deps, token, workbook.id, attach({ ...first(), date: date("2026-01-01") }), true);
  if (opening.status !== "committed") throw new Error("No opening revision.");
  const following = attach({ ...second(opening.revision), date: date("2026-01-02") });
  const latest = await commitDirect(deps, token, workbook.id, following, true);
  if (latest.status !== "committed") throw new Error("No second revision.");
  const read = async () => {
    const answer = await readDirect(deps.rest, token, workbook.id, true);
    if (answer.status !== "ok") throw new Error(`Unreadable: ${answer.status}`);
    return answer;
  };
  const change = (commandId: string, expectedRevision: string, made: StatementChange) =>
    reviseDirect(deps, token, workbook.id, { commandId, expectedRevision, change: made });
  return { ...world, workbook, following, read, change };
}

async function savedThrice() {
  const world = await savedTwice(withSheet);
  const { google, deps, token, workbook, following, read } = world;
  const last = { ...following, commandId: "third", expectedRevision: (await read()).state.revision };
  const added = await commitDirect(deps, token, workbook.id, withSheet({ ...last, date: date("2026-01-03") }), true);
  if (added.status !== "committed") throw new Error(JSON.stringify(added));
  return { ...world, google, middle: following };
}

describe("changing a saved statement", () => {
  it("removes it, keeps the old rows, and puts it back", async () => {
    const { google, deps, token, workbook, read, change } = await savedTwice();
    const before = await read();
    const rows = google.tab(workbook.id, LEDGER_TAB)?.rows.map((row) => [...row]) ?? [];

    const removed = await change("remove-1", before.state.revision, drop("2026-01-02"));
    if (removed.status !== "committed") throw new Error(JSON.stringify(removed));
    const without = await read();
    expect(without.state.snapshots).toEqual(before.state.snapshots.slice(0, -1));
    expect(without.sourceDates).toEqual(before.sourceDates?.slice(0, -1));
    expect(without.takenBack).toEqual({ date: date("2026-01-02"), replaced: false });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.slice(0, rows.length)).toEqual(rows);
    expect(await change("remove-1", before.state.revision, drop("2026-01-02"))).toEqual({
      status: "already-committed",
      revision: removed.revision,
    });
    // An app that does not know this record asks for an update instead of misreading the history.
    expect(await readDirect(deps.rest, token, workbook.id)).toMatchObject({ status: "update-required" });

    expect(await change("undo-1", removed.revision, { kind: "undo" })).toMatchObject({ status: "committed" });
    const back = await read();
    expect(back.state.snapshots).toEqual(before.state.snapshots);
    expect(back.state.funds).toEqual(before.state.funds);
    expect(back.sourceDates).toEqual(before.sourceDates);
    expect(back.takenBack).toBeUndefined();
  });

  it("replaces it under another date and can put the old one back", async () => {
    const { read, change, following } = await savedTwice();
    const before = await read();
    const { statement, commands, source } = following;
    const replaced = await change("replace-1", before.state.revision, {
      kind: "replace",
      of: date("2026-01-02"),
      date: date("2026-01-03"),
      statement,
      commands,
      ...(source === undefined ? {} : { source }),
    });
    if (replaced.status !== "committed") throw new Error(JSON.stringify(replaced));
    const after = await read();
    expect(after.state.snapshots.map((item) => item.date)).toEqual([date("2026-01-01"), date("2026-01-03")]);
    expect(after.takenBack).toEqual({ date: date("2026-01-02"), replaced: true });

    expect(await change("undo-1", replaced.revision, { kind: "undo" })).toMatchObject({ status: "committed" });
    const back = await read();
    expect(back.state.snapshots).toEqual(before.state.snapshots);
    expect(back.sourceDates).toEqual(before.sourceDates);
  });

  it("empties a history of one statement and accepts a new first one", async () => {
    const { deps, token, workbook, read, change } = await savedTwice();
    const one = await change("remove-1", (await read()).state.revision, drop("2026-01-02"));
    if (one.status !== "committed") throw new Error("No removal.");
    const two = await change("remove-2", one.revision, drop("2026-01-01"));
    if (two.status !== "committed") throw new Error(JSON.stringify(two));
    const empty = await read();
    expect(empty.state).toMatchObject({ revision: two.revision, funds: [], snapshots: [] });
    const again = { ...first(two.revision, "again"), date: date("2026-01-01") };
    expect(await commitDirect(deps, token, workbook.id, again, true)).toMatchObject({ status: "committed" });
    const after = await read();
    expect(after.state.snapshots).toHaveLength(1);
    expect(after.takenBack).toBeUndefined();
  });

  it("refuses a change reviewed against an older history", async () => {
    const { read, change } = await savedTwice();
    const { revision } = (await read()).state;
    await change("remove-1", revision, drop("2026-01-02"));
    expect(await change("remove-2", revision, drop("2026-01-02"))).toEqual({ status: "stale" });
  });

  it("deletes an older statement and recalculates the later one, in one write, and puts it back", async () => {
    const { google, read, change, workbook } = await savedThrice();
    const before = await read();
    const rows = google.tab(workbook.id, LEDGER_TAB)?.rows.length ?? 0;

    const removed = await change("remove-1", before.state.revision, drop("2026-01-02"));
    if (removed.status !== "committed") throw new Error(JSON.stringify(removed));
    const without = await read();
    expect(without.state.snapshots.map((item) => item.date)).toEqual([date("2026-01-01"), date("2026-01-03")]);
    expect(without.state.snapshots.at(-1)?.fundsSubtotal).toBe(before.state.snapshots.at(-1)?.fundsSubtotal);
    expect(without.sourceDates).toEqual([date("2026-01-01"), date("2026-01-03")]);
    expect(without.takenBack).toEqual({ date: date("2026-01-02"), replaced: false });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.length).toBeGreaterThan(rows);
    // Released apps do not know schema 7: they ask for an update and write nothing.
    const header = google
      .tab(workbook.id, LEDGER_TAB)
      ?.rows.slice(rows)
      .find((row) => row[1] === "META");
    expect(header?.[2]).toContain('"schema":7');

    expect(await change("undo-1", removed.revision, { kind: "undo" })).toMatchObject({ status: "committed" });
    const back = await read();
    expect(back.state.snapshots).toEqual(before.state.snapshots);
    expect(back.state.funds).toEqual(before.state.funds);
    expect(back.sourceDates).toEqual(before.sourceDates);
    expect(back.takenBack).toBeUndefined();
  });

  it("corrects an older statement, keeps the later bank statements and can put the old one back", async () => {
    const { read, change, middle } = await savedThrice();
    const before = await read();
    const { statement, commands } = middle;
    const replaced = await change("replace-1", before.state.revision, {
      kind: "replace",
      of: date("2026-01-02"),
      date: date("2026-01-02"),
      statement,
      commands,
      source: { sheetName: "Corrected", sheet: bankSheet },
    });
    if (replaced.status !== "committed") throw new Error(JSON.stringify(replaced));
    const after = await read();
    expect(after.state.snapshots).toHaveLength(3);
    expect(after.sourceDates).toEqual(before.sourceDates);
    expect(after.takenBack).toEqual({ date: date("2026-01-02"), replaced: true });

    expect(await change("undo-1", replaced.revision, { kind: "undo" })).toMatchObject({ status: "committed" });
    const back = await read();
    expect(back.state.snapshots).toEqual(before.state.snapshots);
    expect(back.sourceDates).toEqual(before.sourceDates);
  });

  it("refuses to delete a statement that is not saved, and writes nothing", async () => {
    const { google, workbook, read, change } = await savedThrice();
    const { revision } = (await read()).state;
    const rows = google.tab(workbook.id, LEDGER_TAB)?.rows.length;
    expect(await change("remove-1", revision, drop("2026-01-09"))).toMatchObject({ status: "rejected" });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.length).toBe(rows);
  });

  it("describes a recalculated statement's bank decisions from what it now says", async () => {
    const { google, deps, token, workbook, read, change } = await savedThrice();
    await change("remove-1", (await read()).state.revision, drop("2026-01-01"));
    const all = await readAllDirect(deps.rest, token, workbook.id, true);
    if (all.status !== "ok") throw new Error(all.status);
    expect(all.sources.map((source) => source.commands.map((command) => command.action))).toEqual([
      ["Start"],
      ["Keep"],
    ]);
    expect(all.sources[0]?.commands[0]?.openingNetInvested).toBe(all.state.snapshots[0]?.holdings[ISIN]?.netInvested);
    expect(google.tab(workbook.id, LEDGER_TAB)).toBeDefined();
  });
});
