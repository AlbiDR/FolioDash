import { expect, it } from "vitest";
import { interpretStatement } from "../../src/interfaces/web/app/session/interpret-statement";
import { commitDirect, ensureWorkbook, readAllDirect } from "../../src/adapters/google/direct-ledger";
import { FakeGoogle } from "../../src/adapters/google/synthetic/fake-google";
import { rebuildLedger, statementUnits, verifyRebuild } from "../../src/applications/import/rebuild";
import { listedFunds } from "../../src/core/portfolio/share-price";
import type { FundCommand } from "../../src/core/statements/import-plan";
import type { RawSheet } from "../../src/core/statements/raw-sheet";
import { shownIsin } from "../../src/core/values/isin";
import { command, euros } from "../fixtures/ledger-builders";
import { date, februarySheet, januarySheet } from "../fixtures/saved-months";
import { COL, ISIN_A, ISIN_B, ROW, withCell } from "../fixtures/synthetic-fideuram-sheet";

/** A month typed without an ISIN, then the bank's own file for the next one, saved and read back through the sheet (FD-039). */
it("keeps one fund, its shares and its history when a typed fund turns up in a bank file under its ISIN", async () => {
  const google = new FakeGoogle();
  const ready = await ensureWorkbook(google.client, google.token);
  if (ready.status !== "ready") throw new Error("Synthetic setup failed");
  let revision = "";
  const save = async (day: string, sheet: RawSheet, commands: readonly FundCommand[]) => {
    const read = interpretStatement(sheet);
    if (!read.ok) throw new Error("Invalid synthetic statement");
    const outcome = await commitDirect(
      { rest: google.client, newRevision: () => `revision-${day}` },
      google.token,
      ready.workbook.id,
      {
        commandId: `command-${day}`,
        expectedRevision: revision,
        date: date(day),
        statement: read.statement,
        commands,
        source: { sheetName: day, sheet },
      },
    );
    expect(outcome).toEqual({ status: "committed", revision: `revision-${day}` });
    revision = `revision-${day}`;
  };
  const typed = withCell(januarySheet(), ROW.productA, COL.E, undefined);
  const first = interpretStatement(typed);
  const named = first.ok ? (first.statement.funds.find((fund) => shownIsin(fund.isin) === null)?.isin ?? "") : "";
  expect(named).toMatch(/^NAME-/u);

  await save("2026-01-31", typed, [
    command(named, "Start", { openingNetInvested: euros(1000) }),
    command(ISIN_B, "Start", { openingNetInvested: euros(1000) }),
  ]);
  await save("2026-02-28", februarySheet(), [command(named, "Keep", { listedAs: ISIN_A }), command(ISIN_B, "Keep")]);

  const saved = await readAllDirect(google.client, google.token, ready.workbook.id);
  if (saved.status !== "ok") throw new Error("The synthetic sheet was not read back");
  expect(saved.state.funds.map((fund) => fund.isin).toSorted()).toEqual([ISIN_B, named].toSorted());
  expect(saved.state.snapshots[1]?.holdings[named]).toMatchObject({ value: euros(1300), netInvested: euros(1000) });
  // The bank's file is kept as the bank wrote it, and still reproduces the month.
  expect(JSON.stringify(saved.sources)).toContain(ISIN_A);
  expect(verifyRebuild(saved.state, saved.sources, interpretStatement)).toMatchObject({ matching: 2, differing: [] });
  expect(rebuildLedger(saved.sources, interpretStatement, () => "again").status).toBe("rebuilt");

  const units = statementUnits(saved.sources, interpretStatement);
  expect(units.map((month) => Object.keys(month.units).includes(named))).toEqual([true, true]);
  expect(listedFunds(units)).toEqual({ [ISIN_A]: named });
});
