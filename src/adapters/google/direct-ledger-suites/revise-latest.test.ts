import { describe, expect, it } from "vitest";
import {
  date,
  first,
  readyWorkbook,
  second,
  setup,
} from "../../../../tests/fixtures/google-adapters/direct-ledger-support";
import type { LatestChange } from "../../../applications/import/import-model";
import { commitDirect, readDirect, reviseDirect } from "../direct-ledger";
import { LEDGER_TAB } from "../sheets-layout";

async function savedTwice() {
  const world = setup();
  const { google, deps, token } = world;
  const workbook = await readyWorkbook(google);
  const opening = await commitDirect(deps, token, workbook.id, { ...first(), date: date("2026-01-01") }, true);
  if (opening.status !== "committed") throw new Error("No opening revision.");
  const following = { ...second(opening.revision), date: date("2026-01-02") };
  const latest = await commitDirect(deps, token, workbook.id, following, true);
  if (latest.status !== "committed") throw new Error("No second revision.");
  const read = async () => {
    const answer = await readDirect(deps.rest, token, workbook.id, true);
    if (answer.status !== "ok") throw new Error(`Unreadable: ${answer.status}`);
    return answer;
  };
  const change = (commandId: string, expectedRevision: string, made: LatestChange) =>
    reviseDirect(deps, token, workbook.id, { commandId, expectedRevision, change: made });
  return { ...world, workbook, following, read, change };
}

describe("changing the latest statement", () => {
  it("removes it, keeps the old rows, and puts it back", async () => {
    const { google, deps, token, workbook, read, change } = await savedTwice();
    const before = await read();
    const rows = google.tab(workbook.id, LEDGER_TAB)?.rows.map((row) => [...row]) ?? [];

    const removed = await change("remove-1", before.state.revision, { kind: "remove" });
    if (removed.status !== "committed") throw new Error(JSON.stringify(removed));
    const without = await read();
    expect(without.state.snapshots).toEqual(before.state.snapshots.slice(0, -1));
    expect(without.sourceDates).toEqual(before.sourceDates?.slice(0, -1));
    expect(without.takenBack).toEqual({ date: date("2026-01-02"), replaced: false });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.slice(0, rows.length)).toEqual(rows);
    expect(await change("remove-1", before.state.revision, { kind: "remove" })).toEqual({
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
    const one = await change("remove-1", (await read()).state.revision, { kind: "remove" });
    if (one.status !== "committed") throw new Error("No removal.");
    const two = await change("remove-2", one.revision, { kind: "remove" });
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
    await change("remove-1", revision, { kind: "remove" });
    expect(await change("remove-2", revision, { kind: "remove" })).toEqual({ status: "stale" });
  });
});
