import { describe, expect, it } from "vitest";
import {
  commitDirect,
  ensureWorkbook,
  readAllDirect,
  readDirect,
  reviseDirect,
} from "../../src/adapters/google/direct-ledger";
import { FakeGoogle } from "../../src/adapters/google/synthetic/fake-google";
import type { StatementChange } from "../../src/applications/import/import-model";
import { rebuildLedger, verifyRebuild } from "../../src/applications/import/rebuild";
import { hasDenseHistory } from "../../src/core/portfolio/ledger";
import type { FundCommand } from "../../src/core/statements/import-plan";
import type { RawSheet } from "../../src/core/statements/raw-sheet";
import type { FundChange } from "../../src/core/statements/statement-change";
import { nameFundId } from "../../src/core/values/isin";
import { interpretStatement } from "../../src/interfaces/web/app/session/interpret-statement";
import { command, euros } from "../fixtures/ledger-builders";
import { date, februarySheet, januarySheet } from "../fixtures/saved-months";
import { COL, ISIN_A, ISIN_B, ROW, number, text, withCell, withoutRow } from "../fixtures/synthetic-fideuram-sheet";

/** The same synthetic sheet with the second fund left out. */
function onlyA(sheet: RawSheet): RawSheet {
  const value = (sheet.rows[ROW.productA] as readonly { readonly text: string }[])[COL.M]?.text ?? "";
  let cut = withCell(sheet, ROW.fundsCategory, COL.M, number(value));
  cut = withCell(cut, ROW.total, COL.M, text(`${String(Number(value) + 500).replace(/^(\d)/u, "$1.")},00  € `));
  return withoutRow(withoutRow(cut, ROW.productB), ROW.contractB);
}

const keep = (isin: string): FundCommand => command(isin, "Keep");
const start = (isin: string): FundCommand => command(isin, "Start", { openingNetInvested: euros(1000) });

/** Saves synthetic bank statements through the sheet, then fixes the newest one, checks as the app does, and undoes. */
async function history(months: readonly (readonly [string, RawSheet, readonly FundCommand[]])[]) {
  const google = new FakeGoogle();
  const ready = await ensureWorkbook(google.client, google.token);
  if (ready.status !== "ready") throw new Error("Synthetic setup failed");
  const { id } = ready.workbook;
  let count = 0;
  const deps = { rest: google.client, newRevision: () => `revision-${String(++count)}` };
  let revision = "";
  for (const [day, sheet, commands] of months) {
    const read = interpretStatement(sheet);
    if (!read.ok) throw new Error(read.message);
    const request = { commandId: `command-${day}`, expectedRevision: revision, date: date(day), commands };
    const outcome = await commitDirect(deps, google.token, id, {
      ...request,
      statement: read.statement,
      source: { sheetName: day, sheet },
    });
    if (outcome.status !== "committed") throw new Error(JSON.stringify(outcome));
    revision = outcome.revision;
  }
  const read = async () => {
    const all = await readAllDirect(google.client, google.token, id, true);
    if (all.status !== "ok") throw new Error(all.status);
    return all;
  };
  const check = async () => {
    const all = await read();
    const cadence = hasDenseHistory(all.state) ? "valuation-date" : "monthly";
    expect(verifyRebuild(all.state, all.sources, interpretStatement, cadence)).toMatchObject({
      matching: all.state.snapshots.length,
      withoutStatement: 0,
      differing: [],
      unreadable: [],
    });
    expect(rebuildLedger(all.sources, interpretStatement, () => "again", cadence).status).toBe("rebuilt");
    return all;
  };
  const change = async (made: StatementChange) => {
    const current = await readDirect(google.client, google.token, id, true);
    if (current.status !== "ok") throw new Error(current.status);
    return reviseDirect(deps, google.token, id, {
      commandId: `change-${String(++count)}`,
      expectedRevision: current.state.revision,
      change: made,
    });
  };
  const fix = async (of: string, changes: readonly FundChange[]) => {
    expect(await change({ kind: "amend", of: date(of), funds: [], changes })).toMatchObject({ status: "committed" });
    return check();
  };
  /** One fix, checked, then put back to exactly what was there. */
  const fixAndPutBack = async (of: string, changes: readonly FundChange[]) => {
    const before = await check();
    const after = await fix(of, changes);
    expect(await change({ kind: "undo" })).toMatchObject({ status: "committed" });
    const back = await check();
    expect(back.state.snapshots).toEqual(before.state.snapshots);
    expect(back.state.funds).toEqual(before.state.funds);
    expect(back.sources.map(({ date, commands, sheet }) => ({ date, commands, sheet }))).toEqual(
      before.sources.map(({ date, commands, sheet }) => ({ date, commands, sheet })),
    );
    return after;
  };
  /** A statement saved before a later one, whose own decisions then are `next`. */
  const insert = async (day: string, sheet: RawSheet, own: readonly FundCommand[], next: readonly FundCommand[]) => {
    const read = interpretStatement(sheet);
    if (!read.ok) throw new Error(read.message);
    const source = { sheetName: day, sheet };
    const request = { commandId: `command-${day}`, expectedRevision: "", date: date(day), commands: own };
    const made = { kind: "insert", ...request, statement: read.statement, source, next } as const;
    expect(await change(made)).toMatchObject({ status: "committed" });
  };
  return { check, fix, fixAndPutBack, change, insert };
}

const BOTH = [
  ["2026-01-31", januarySheet(), [start(ISIN_A), start(ISIN_B)]],
  ["2026-02-28", februarySheet(), [keep(ISIN_A), keep(ISIN_B)]],
] as const;
/** The second fund leaves the bank's file in February, sold. */
const SOLD = [
  BOTH[0],
  ["2026-02-28", onlyA(februarySheet()), [keep(ISIN_A), command(ISIN_B, "Close", { moneyOut: euros(1600) })]],
] as const;
const missed: FundChange = { kind: "add", isin: "", name: "Missed fund", moneyIn: euros(200), value: euros(210) };

describe("fixing which funds a saved statement holds keeps its bank statement in agreement", () => {
  it("adds a fund the file does not list, then takes it off again", async () => {
    const world = await history(BOTH);
    await world.fixAndPutBack("2026-02-28", [missed]);
    await world.fix("2026-02-28", [missed]);
    const after = await world.fixAndPutBack("2026-02-28", [{ kind: "remove", isin: nameFundId("Missed fund") }]);
    expect(after.state.funds).toHaveLength(2);
  });

  it("sells a listed fund, then undoes the sale", async () => {
    const world = await history(BOTH);
    const sold: FundChange = { kind: "sold", isin: ISIN_A, moneyOut: euros(1250) };
    await world.fixAndPutBack("2026-02-28", [sold, missed]);
    await world.fix("2026-02-28", [sold]);
    await world.fix("2026-02-28", [{ kind: "kept", isin: ISIN_A, value: euros(1275) }]);
  });

  it("undoes a sale the file shows by leaving the fund out", async () => {
    const world = await history(SOLD);
    await world.fixAndPutBack("2026-02-28", [{ kind: "kept", isin: ISIN_B, value: euros(1610) }]);
  });

  it("buys a sold fund again, and then sells a month further without it", async () => {
    const world = await history([
      ...SOLD,
      ["2026-03-31", onlyA(februarySheet()), [keep(ISIN_A), command(ISIN_B, "Closed")]],
    ]);
    const again: FundChange = { kind: "rebought", isin: ISIN_B, value: euros(900), moneyIn: euros(880) };
    await world.fixAndPutBack("2026-03-31", [again]);
    await world.fix("2026-03-31", [again]);
  });

  it("takes off a fund the file lists, first bought there, and can add it back", async () => {
    const world = await history([
      ["2026-01-31", onlyA(januarySheet()), [start(ISIN_A)]],
      ["2026-02-28", februarySheet(), [keep(ISIN_A), command(ISIN_B, "Add", { moneyIn: euros(1500) })]],
    ]);
    const off: FundChange = { kind: "remove", isin: ISIN_B };
    const after = await world.fixAndPutBack("2026-02-28", [off]);
    expect(after.state.funds.map((fund) => fund.isin)).toEqual([ISIN_A]);
    await world.fix("2026-02-28", [off]);
    await world.fix("2026-02-28", [
      { kind: "add", isin: ISIN_B, name: "Example Fund B", moneyIn: euros(1500), value: euros(1590) },
    ]);
    // A change further back recalculates the newest statement, and what was done by hand stays.
    expect(await world.change({ kind: "remove", of: date("2026-01-31") })).toMatchObject({ status: "committed" });
    await world.check();
  });

  it("refuses to add a fund the file already lists for one known by name", async () => {
    const typed = withCell(januarySheet(), ROW.productA, COL.E, undefined);
    const read = interpretStatement(typed);
    const named = read.ok ? (read.statement.funds.find((fund) => fund.isin !== ISIN_B)?.isin ?? "") : "";
    const world = await history([
      ["2026-01-31", typed, [start(named), start(ISIN_B)]],
      ["2026-02-28", februarySheet(), [command(named, "Keep", { listedAs: ISIN_A }), keep(ISIN_B)]],
    ]);
    const change: FundChange = { ...missed, kind: "add", isin: ISIN_A, moneyIn: euros(1), value: euros(1) };
    expect(await world.change({ kind: "amend", of: date("2026-02-28"), funds: [], changes: [change] })).toEqual({
      status: "rejected",
      messages: ["That fund is already on this statement under another name."],
    });
    await world.fixAndPutBack("2026-02-28", [{ kind: "sold", isin: named, moneyOut: euros(1300) }]);
  });

  it("puts back a fix of a statement that carries money from a deleted one", async () => {
    const world = await history([
      BOTH[0],
      ["2026-02-28", februarySheet(), [command(ISIN_A, "Keep", { moneyIn: euros(100) }), keep(ISIN_B)]],
      ["2026-03-31", februarySheet(), [keep(ISIN_A), keep(ISIN_B)]],
    ]);
    expect(await world.change({ kind: "remove", of: date("2026-02-28") })).toMatchObject({ status: "committed" });
    await world.fixAndPutBack("2026-03-31", [{ kind: "sold", isin: ISIN_B, moneyOut: euros(1600) }]);
  });

  it("puts back a fix of a statement whose taken-off fund a later insertion put before it", async () => {
    const world = await history([
      ["2026-01-31", onlyA(januarySheet()), [start(ISIN_A)]],
      ["2026-03-31", februarySheet(), [keep(ISIN_A), command(ISIN_B, "Add", { moneyIn: euros(1500) })]],
    ]);
    await world.fix("2026-03-31", [{ kind: "remove", isin: ISIN_B }]);
    await world.insert(
      "2026-02-28",
      februarySheet(),
      [keep(ISIN_A), command(ISIN_B, "Add", { moneyIn: euros(1500) })],
      [keep(ISIN_A), command(ISIN_B, "Close", { moneyOut: euros(1600) })],
    );
    await world.check();
    await world.fixAndPutBack("2026-03-31", [missed]);
  });

  it("writes nothing for a change that does not fit", async () => {
    const world = await history(BOTH);
    expect(await world.change({ kind: "amend", of: date("2026-01-31"), funds: [], changes: [missed] })).toEqual({
      status: "rejected",
      messages: ["To add or sell a fund, edit your newest statement."],
    });
  });
});
