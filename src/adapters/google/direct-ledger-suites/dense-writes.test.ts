import { describe, expect, it } from "vitest";
import {
  date,
  first,
  readyWorkbook,
  second,
  setup,
} from "../../../../tests/fixtures/google-adapters/direct-ledger-support";
import { syntheticHistory } from "../../../../tests/fixtures/synthetic-history";
import { fromSpreadsheetSerial, toSpreadsheetSerial } from "../../../core/values/iso-date";
import { commitDirect, outcomeDirect, readAllDirect, readDirect, restoreDirect } from "../direct-ledger";
import { LEDGER_TAB } from "../sheets-layout";

async function openHistory() {
  const world = setup();
  const { google, deps, token } = world;
  const workbook = await readyWorkbook(google);
  const opening = await commitDirect(deps, token, workbook.id, { ...first(), date: date("2026-01-01") }, true);
  if (opening.status !== "committed") throw new Error("No opening revision.");
  const following = { ...second(opening.revision), date: date("2026-01-02") };
  return { ...world, workbook, following };
}

describe("gated valuation-date writes", () => {
  it("promotes only after a second valuation that month, preserves the legacy prefix and refuses duplicates", async () => {
    const { google, deps, token, workbook, following } = await openHistory();
    const tab = google.tab(workbook.id, LEDGER_TAB);
    if (tab === undefined) throw new Error("No synthetic ledger tab.");
    const legacy = tab.rows.map((row) => [...row]);
    expect(await commitDirect(deps, token, workbook.id, following)).toMatchObject({ status: "rejected" });
    expect(tab.rows).toEqual(legacy);
    expect(await readDirect(deps.rest, token, workbook.id)).toMatchObject({ status: "ok" });
    const committed = await commitDirect(deps, token, workbook.id, following, true);
    if (committed.status !== "committed") throw new Error("No valuation-date revision.");
    const current = google.tab(workbook.id, LEDGER_TAB)?.rows;
    expect(current?.slice(0, legacy.length)).toEqual(legacy);
    expect(await readDirect(deps.rest, token, workbook.id)).toMatchObject({ status: "update-required" });
    expect(await readDirect(deps.rest, token, workbook.id, true)).toMatchObject({ status: "ok" });
    expect(await outcomeDirect(deps.rest, token, workbook.id, following.commandId, true)).toEqual({
      status: "committed",
    });
    expect(await commitDirect(deps, token, workbook.id, following, true)).toEqual({
      status: "already-committed",
      revision: committed.revision,
    });
    expect(
      await commitDirect(deps, token, workbook.id, { ...following, statement: first().statement }, true),
    ).toMatchObject({
      status: "rejected",
    });
    expect(
      await commitDirect(
        deps,
        token,
        workbook.id,
        { ...following, commandId: "same-date", expectedRevision: committed.revision },
        true,
      ),
    ).toMatchObject({
      status: "rejected",
    });
    expect(await commitDirect(deps, token, workbook.id, { ...following, commandId: "old-review" }, true)).toEqual({
      status: "stale",
    });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows).toEqual(current);
  });

  it("reconciles the first compact append when its acknowledgement is lost", async () => {
    const { google, deps, token, workbook, following } = await openHistory();
    google.faults.push({ match: /:batchUpdate$/u, append: true, applyFirst: true, network: true });
    expect(await commitDirect(deps, token, workbook.id, following, true)).toMatchObject({
      status: "already-committed",
    });
    expect(await outcomeDirect(deps.rest, token, workbook.id, following.commandId, true)).toEqual({
      status: "committed",
    });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(2);
  });

  it("keeps a missing recovery destination stable across lost responses and allows append afterwards", async () => {
    const primary = await openHistory();
    const { deps, token, workbook, following } = primary;
    expect(await commitDirect(deps, token, workbook.id, following, true)).toMatchObject({ status: "committed" });
    const original = await readAllDirect(deps.rest, token, workbook.id, true);
    if (original.status !== "ok") throw new Error("No original ledger.");
    const destination = setup();
    expect(await restoreDirect(destination.deps, destination.token, original.state, null)).toEqual({
      status: "invalid",
    });
    expect(destination.google.files.size).toBe(0);
    destination.google.faults.push({ match: /:batchUpdate$/u, append: true, network: true });
    const uncertain = await restoreDirect(destination.deps, destination.token, original.state, null, true);
    if (uncertain.status !== "unknown") throw new Error("The injected interruption was not detected.");
    expect(await readDirect(destination.deps.rest, destination.token, uncertain.workbook.id, true)).toMatchObject({
      status: "ok",
      state: { snapshots: [] },
    });
    destination.google.faults.push({ match: /:batchUpdate$/u, append: true, applyFirst: true, network: true });
    const saved = await restoreDirect(destination.deps, destination.token, original.state, null, true);
    if (saved.status !== "restored") throw new Error("The device history did not restore.");
    expect(saved.workbook).toEqual(uncertain.workbook);
    expect(destination.google.files.size).toBe(1);
    expect(await readDirect(destination.deps.rest, destination.token, saved.workbook.id)).toMatchObject({
      status: "update-required",
    });
    expect({ ...saved.ledger, revision: original.state.revision }).toEqual(original.state);
    const append = { ...following, expectedRevision: saved.ledger.revision, date: date("2026-01-03") };
    expect(await commitDirect(destination.deps, destination.token, saved.workbook.id, append, true)).toMatchObject({
      status: "committed",
    });
    const repeated = await restoreDirect(destination.deps, destination.token, original.state, saved.workbook, true);
    expect(repeated).toMatchObject({
      status: "restored",
      ledger: { snapshots: [{ date: "2026-01-01" }, { date: "2026-01-02" }, { date: "2026-01-03" }] },
    });
    expect(
      await restoreDirect(
        destination.deps,
        destination.token,
        { ...original.state, revision: "unrelated" },
        saved.workbook,
        true,
      ),
    ).toEqual({ status: "not-empty" });
  });

  it("restores 50 funds over 1096 distinct daily dates in one compact revision", async () => {
    const { google, deps, token } = setup();
    const monthly = syntheticHistory(1096, 50);
    const firstDate = date("2024-01-01");
    const serial = toSpreadsheetSerial(firstDate);
    const history = {
      ...monthly,
      funds: monthly.funds.map((fund) => ({ ...fund, firstDate })),
      snapshots: monthly.snapshots.map((snapshot, index) => {
        const day = fromSpreadsheetSerial(serial + index, false);
        if (day === null) throw new Error("Invalid synthetic date.");
        return { ...snapshot, date: day };
      }),
    };
    const checked = await restoreDirect(deps, token, history, null, true);
    if (checked.status !== "restored") throw new Error("No compact restored revision.");
    expect(checked.ledger.snapshots).toHaveLength(1096);
    expect(checked.ledger.funds).toEqual(history.funds);
    expect(checked.ledger.snapshots.at(-1)).toEqual(history.snapshots.at(-1));
    expect(google.tab(checked.workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(1);
  }, 30_000);
});
