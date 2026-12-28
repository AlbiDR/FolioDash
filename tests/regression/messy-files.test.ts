import { describe, expect, it } from "vitest";
import { type CandidateStatement, interpretFideuramSheet } from "../../src/adapters/fideuram/fideuram-layout";
import type { LedgerState } from "../../src/core/portfolio/ledger";
import { crossedFunds } from "../../src/core/statements/crossed-funds";
import type { RawSheet } from "../../src/core/statements/raw-sheet";
import { decimalToString } from "../../src/core/values/decimal";
import { type MessySheet, cleanSheet, messySheets } from "../fixtures/messy-sheets";
import { date } from "../fixtures/ledger-builders";

/**
 * Thousands of sheets, each broken by rule, judged by the result and not by the mistake: what is accepted holds the true
 * figures, or says what is different. Nothing else may pass.
 */
function read(sheet: RawSheet): CandidateStatement {
  const result = interpretFideuramSheet(sheet);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.statement;
}

const TRUTH = read(cleanSheet());
const SAVED: LedgerState = {
  revision: "synthetic",
  snapshots: [],
  funds: TRUTH.funds.map(({ isin, name }) => ({ isin, name, fullName: name, firstDate: date("2026-01-31") })),
};

const shares = (statement: CandidateStatement, isin: string): number | null => {
  const quantity = statement.funds.find((fund) => fund.isin === isin)?.quantity ?? null;
  return quantity === null ? null : Number(decimalToString(quantity));
};

/** What an accepted sheet gets wrong without a word, or null. */
function silentlyWrong(sheet: RawSheet): string | null {
  const result = interpretFideuramSheet(sheet);
  if (!result.ok) {
    return result.issues.every((issue) => issue.message.trim() !== "") && result.issues.length > 0
      ? null
      : "refused without a reason";
  }
  const { statement } = result;
  // A category nobody knows is asked about, and so is a fund that is new or gone.
  if (statement.categories.some((category) => !category.known) || crossedFunds(SAVED, statement).length > 0)
    return null;
  const said = statement.adjustments.map((entry) => entry.message).join("\n");
  for (const fund of TRUTH.funds) {
    const found = statement.funds.find((entry) => entry.isin === fund.isin);
    if (found === undefined) continue;
    if (found.marketValue !== fund.marketValue) return `the value of ${fund.name}`;
    const [is, was] = [shares(statement, fund.isin), shares(TRUTH, fund.isin)];
    // The bank rounds the price it shows, so a slip in the last decimals of the shares cannot be told from that rounding.
    const hidden = is !== null && was !== null && Math.abs(is - was) < 0.01;
    if (is !== was && !hidden && !said.includes(found.name)) return `the shares of ${fund.name}`;
  }
  return null;
}

const silent = (sheets: readonly MessySheet[]): readonly string[] =>
  sheets.flatMap(({ mistake, sheet }) => {
    const wrong = silentlyWrong(sheet);
    return wrong === null ? [] : [`${mistake}: ${wrong}`];
  });

describe("bank sheets broken by people and programs", () => {
  const all = messySheets();

  it("reads the clean sheet with nothing to say", () => {
    expect(TRUTH.adjustments).toEqual([]);
    expect(TRUTH.fundsSubtotal).toBe(504625);
  });

  it("saves nothing wrong in silence after one mistake", () => {
    expect(all.length).toBeGreaterThan(8000);
    expect(silent(all)).toEqual([]);
  }, 30_000);

  it("saves nothing wrong in silence after two", () => {
    const passed = all.filter(({ sheet }) => interpretFideuramSheet(sheet).ok);
    // Evenly spread over every kind of first mistake that is let through, each followed by a different part of the second.
    const first = passed.filter((_, at) => at % Math.ceil(passed.length / 8) === 0);
    expect(first.length).toBeGreaterThan(5);
    const both = first.flatMap(({ mistake, sheet }, part) =>
      silent(messySheets(sheet).filter((_, at) => at % 4 === part % 4)).map((wrong) => `${mistake} + ${wrong}`),
    );
    expect(both).toEqual([]);
    // Thousands of sheets: a second here, over five on a busy CI runner that also measures coverage.
  }, 30_000);
});
