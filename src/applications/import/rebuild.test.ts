import { describe, expect, it } from "vitest";
import { cents, date, interpret, twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { fromSpreadsheetSerial, toSpreadsheetSerial } from "../../core/values/iso-date";
import { parseStoredSheet } from "../../core/statements/raw-sheet";
import { validateLedger } from "../../core/portfolio/ledger";
import { amendStatement } from "../../core/statements/statement-change";
import { applyImport } from "../../core/statements/import-plan";
import { rebuildLedger, verifyRebuild } from "./rebuild";

describe("verifyRebuild", () => {
  it("confirms every month rebuilds exactly from its stored statement and decisions", () => {
    const { ledger, sources } = twoSavedMonths();
    expect(verifyRebuild(ledger, sources, interpret)).toEqual({
      months: 2,
      matching: 2,
      withoutStatement: 0,
      differing: [],
      unreadable: [],
    });
  });

  it("counts months saved before statements were kept, rather than calling them wrong", () => {
    const { ledger } = twoSavedMonths(false);
    expect(verifyRebuild(ledger, [], interpret)).toEqual({
      months: 2,
      matching: 0,
      withoutStatement: 2,
      differing: [],
      unreadable: [],
    });
  });

  it("takes a value the person corrected in place of the statement's own", () => {
    const { ledger, sources } = twoSavedMonths();
    const saved = ledger.snapshots[1];
    const [isin, holding] = Object.entries(saved?.holdings ?? {})[0] ?? [];
    if (saved === undefined || isin === undefined || holding === undefined) throw new Error("No holding.");
    const value = cents(holding.value + 500);
    const correction = { isin, value, moneyIn: holding.moneyIn, moneyOut: holding.moneyOut, comment: holding.comment };
    const amended = amendStatement(ledger, saved.date, correction, "corrected");
    if (!amended.ok) throw new Error(amended.message);
    expect(verifyRebuild(amended.state, sources, interpret).differing).toEqual([saved.date]);
    const noted = sources.map((source) =>
      source.date !== saved.date
        ? source
        : {
            ...source,
            commands: source.commands.map((command) =>
              command.isin === isin ? { ...command, correctedValue: value } : command,
            ),
          },
    );
    expect(verifyRebuild(amended.state, noted, interpret)).toMatchObject({ matching: 2, differing: [] });
  });

  it("flags a month whose saved figures no longer match what its statement produces", () => {
    const { ledger, sources } = twoSavedMonths();
    const tampered = {
      ...ledger,
      snapshots: ledger.snapshots.map((snapshot, index) =>
        index === 1 ? { ...snapshot, fundsSubtotal: cents(1) } : snapshot,
      ),
    };
    const report = verifyRebuild(tampered, sources, interpret);
    expect(report.differing).toEqual(["2026-02-28"]);
    expect(report.matching).toBe(1);
  });

  it("flags a stored statement that can no longer be read, without hiding the other months", () => {
    const { ledger, sources } = twoSavedMonths();
    const broken = sources.map((source, index) =>
      index === 0 ? { ...source, sheet: { date1904: false, rows: [] } } : source,
    );
    const report = verifyRebuild(ledger, broken, interpret);
    expect(report.unreadable).toEqual(["2026-01-31"]);
    expect(report.matching).toBe(1);
  });

  it("checks one month even when an earlier month has no statement", () => {
    const { ledger, sources } = twoSavedMonths();
    const report = verifyRebuild(ledger, sources.slice(1), interpret);
    expect(report).toMatchObject({ months: 2, matching: 1, withoutStatement: 1 });
  });

  it("reports ambiguous source evidence for one date while still checking the others", () => {
    const { ledger, sources } = twoSavedMonths();
    const [one, two] = sources;
    if (one === undefined || two === undefined) throw new Error("Expected two sources.");
    const competing = { ...one, sheet: two.sheet };
    for (const evidence of [
      [one, competing, two],
      [competing, one, two],
    ]) {
      expect(verifyRebuild(ledger, evidence, interpret)).toEqual({
        months: 2,
        matching: 1,
        withoutStatement: 0,
        differing: [],
        unreadable: [one.date],
      });
    }
  });
});

describe("three years of daily observations with explicit date-based policy", () => {
  it("rebuilds and verifies every day, including 29 February, while production storage refuses it", () => {
    const { sources, store, sheet } = twoSavedMonths();
    const [opening, subsequent] = sources;
    const firstFund = opening?.commands[0];
    if (opening === undefined || subsequent === undefined || firstFund?.openingNetInvested === undefined)
      throw new Error("Expected source fixtures and an opening balance.");
    const start = toSpreadsheetSerial(date("2024-01-01"));
    const end = toSpreadsheetSerial(date("2026-12-31"));
    const daily = Array.from({ length: end - start + 1 }, (_, index) => {
      const day = fromSpreadsheetSerial(start + index, false);
      if (day === null) throw new Error("Expected a date at every serial.");
      const source = index === 0 ? opening : subsequent;
      const commands = source.commands.map((command) => {
        if (command.isin !== firstFund.isin) return command;
        if (day === "2024-02-29") return { ...command, moneyIn: cents(120) };
        if (day === "2024-03-01") return { ...command, moneyOut: cents(30) };
        return command;
      });
      return { ...source, commands, date: day, commandId: `daily-${String(index)}` };
    });
    expect(daily).toHaveLength(1096);
    expect(daily[59]?.date).toBe("2024-02-29");
    expect(daily.at(-1)?.date).toBe("2026-12-31");
    const monthly = rebuildLedger(daily, interpret, () => "monthly");
    expect(monthly).toMatchObject({ status: "failed", date: "2024-01-02" });

    const rebuilt = rebuildLedger(daily.toReversed(), interpret, () => "daily-proof", "valuation-date");
    if (rebuilt.status !== "rebuilt") throw new Error(`Daily replay failed on ${rebuilt.date}: ${rebuilt.message}`);
    expect(rebuilt.ledger.snapshots.map((snapshot) => snapshot.date)).toEqual(daily.map((source) => source.date));
    expect(rebuilt.ledger.snapshots.at(-1)?.holdings[firstFund.isin]?.netInvested).toBe(
      firstFund.openingNetInvested + cents(90),
    );
    expect(validateLedger(rebuilt.ledger, "valuation-date")).toEqual([]);
    expect(verifyRebuild(rebuilt.ledger, daily, interpret, "valuation-date")).toEqual({
      months: 1096,
      matching: 1096,
      withoutStatement: 0,
      differing: [],
      unreadable: [],
    });
    const missing = daily.filter((source) => source.date !== "2024-02-29");
    expect(verifyRebuild(rebuilt.ledger, missing, interpret, "valuation-date")).toMatchObject({
      matching: 1095,
      withoutStatement: 1,
    });
    const raw = parseStoredSheet(subsequent.sheet);
    if (raw === null) throw new Error("Expected a stored statement.");
    const inputs = interpret(raw);
    if (!inputs.ok) throw new Error("Expected the synthetic statement to parse.");
    for (const when of [date("2026-12-31"), date("2026-12-30")]) {
      const result = applyImport(
        rebuilt.ledger,
        inputs.statement,
        when,
        subsequent.commands,
        "no-append",
        "valuation-date",
      );
      expect(result).toMatchObject({ ok: false, issues: [{ code: "date-not-later" }] });
    }
    const before = [...sheet.rows];
    expect(() => {
      store.publish(rebuilt.ledger, { revision: "daily-proof", commandId: "daily-proof", requestHash: "synthetic" });
    }).toThrow("The revision is invalid.");
    expect(sheet.rows).toEqual(before);
  }, 15_000);
});

describe("rebuildLedger: the sheet is complete", () => {
  it("re-creates the whole ledger from nothing but the stored statements and decisions", () => {
    const { ledger, sources } = twoSavedMonths();
    let counter = 0;
    const rebuilt = rebuildLedger(sources, interpret, () => `rebuild-${String(++counter)}`);
    expect(rebuilt.status).toBe("rebuilt");
    if (rebuilt.status !== "rebuilt") return;
    expect(rebuilt.ledger.snapshots).toEqual(ledger.snapshots);
    expect(rebuilt.ledger.funds.map((fund) => fund.isin)).toEqual(ledger.funds.map((fund) => fund.isin));
  });

  it("stops and names the month when a statement cannot be rebuilt", () => {
    const { sources } = twoSavedMonths();
    const broken = sources.map((source, index) =>
      index === 1 ? { ...source, sheet: { date1904: false, rows: [] } } : source,
    );
    const result = rebuildLedger(broken, interpret, () => "r");
    expect(result).toMatchObject({ status: "failed", date: "2026-02-28" });
  });
});
