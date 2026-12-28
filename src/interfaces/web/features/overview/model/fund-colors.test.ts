import { type EuroCents, ZERO_CENTS } from "../../../../../core/values/money";
import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import type { FundColor } from "../../../presentation/fund-color";
import { type LedgerState, EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { insertStatement, insertionSteps } from "../../../../../core/statements/insertion";
import { type FundCommand, type StatementInput, applyImport } from "../../../../../core/statements/import-plan";
import { decisionsFor } from "../../../../../core/statements/statement-change";
import { demoLedger, demoPortfolio } from "../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { SORT_CHOICES, sortHoldings } from "./holdings-sort";
import type { OverviewFund } from "./overview-model";
import { FUND_COLOR_SETS, FUND_COLOR_SLOTS, fundColors, soldShades } from "./fund-colors";

type History = Pick<OverviewFund, "isin" | "status" | "actions">;
const ACTIONS = { S: "Start", A: "Add", K: "Keep", C: "Close", R: "Reopen", x: "Closed", ".": null } as const;

/** A fund from one letter a statement: S or A bought, K kept, C sold, x still sold, R bought again, a dot before it. */
function fund(isin: string, letters: string): History {
  const actions = letters.split("").map((letter) => ACTIONS[letter as keyof typeof ACTIONS]);
  const last = actions.at(-1);
  return { isin, status: last === "Close" || last === "Closed" ? "closed" : "active", actions };
}

const shown = (color: FundColor | undefined): string =>
  color === undefined
    ? "none"
    : color.kind === "held"
      ? `${String(color.slot)} of ${String(color.of)}`
      : `gray ${color.shade.toFixed(2)}`;
const read = (...funds: History[]): Record<string, string> =>
  Object.fromEntries([...fundColors(funds)].map(([isin, color]) => [isin, shown(color)]));

describe("the colors of held funds", () => {
  it("are the set made for as many funds as are held, in the model's fund order", () => {
    expect(read()).toEqual({});
    expect(read(fund("A", "S"))).toEqual({ A: "1 of 1" });
    expect(read(fund("A", "SKK"), fund("B", "..A"), fund("C", ".AK"))).toEqual({
      A: "1 of 3",
      B: "2 of 3",
      C: "3 of 3",
    });
  });

  it("are chosen again when a fund is sold, bought, or bought again", () => {
    expect(read(fund("A", "SK"), fund("B", "SK"), fund("C", "SK"))).toEqual({ A: "1 of 3", B: "2 of 3", C: "3 of 3" });
    const oneSold = { A: "1 of 2", B: "gray 0.00", C: "2 of 2" };
    expect(read(fund("A", "SKK"), fund("B", "SKC"), fund("C", "SKK"))).toEqual(oneSold);
    expect(read(fund("A", "SKKK"), fund("B", "SKCR"), fund("C", "SKKK"))).toMatchObject({ B: "2 of 3", C: "3 of 3" });
  });

  it("depend on the funds held now alone, not on how that came about", () => {
    expect(read(fund("A", "SKKK"), fund("B", "S.CR"), fund("C", "...A"))).toEqual(
      read(fund("A", "S"), fund("B", "S"), fund("C", "S")),
    );
  });

  it("go on past the last set, and are used again when there are no more", () => {
    const colors = read(...Array.from({ length: FUND_COLOR_SLOTS + 2 }, (_, index) => fund(`F${String(index)}`, "SK")));
    expect(colors["F0"]).toBe(`1 of ${String(FUND_COLOR_SETS)}`);
    expect(colors["F39"]).toBe("40 of 24");
    expect(colors["F40"]).toBe("1 of 24");
    expect(colors["F41"]).toBe("2 of 24");
  });
});

describe("what never changes a color", () => {
  const { funds } = demoPortfolio("typical");
  const colors = [...fundColors(funds)];

  it("is a value, a share or a gain", () => {
    const moved = funds.map((entry, index) =>
      entry.latest === null
        ? entry
        : { ...entry, latest: { ...entry.latest, value: (100 * (index + 1)) as EuroCents, share: 1 / (index + 2) } },
    );
    expect([...fundColors(moved)]).toEqual(colors);
  });

  it("is a statement that keeps the same funds", () => {
    const later = funds.map((entry) => ({
      ...entry,
      actions: [...(entry.actions ?? []), entry.status === "closed" ? ("Closed" as const) : ("Keep" as const)],
    }));
    expect([...fundColors(later)]).toEqual(colors);
  });

  it("is sorting, searching or filtering Holdings: each is a view of the list, and the colors are read from the whole one", () => {
    const before = funds.map(({ isin }) => isin);
    for (const choice of SORT_CHOICES) sortHoldings(funds, choice);
    expect(funds.map(({ isin }) => isin)).toEqual(before);
    expect([...fundColors(funds)]).toEqual(colors);
  });
});

describe("the grays of sold funds", () => {
  it("are spread evenly between the two ends, far apart for funds sold one after the other", () => {
    expect(soldShades(0)).toEqual([]);
    expect(soldShades(1)).toEqual([0]);
    expect(soldShades(2)).toEqual([0, 1]);
    expect(soldShades(3)).toEqual([0, 1, 0.5]);
    expect(soldShades(4)).toEqual([0, 2 / 3, 1 / 3, 1]);
    expect(soldShades(8).map((shade) => Math.round(shade * 7))).toEqual([0, 4, 1, 5, 2, 6, 3, 7]);
    for (let count = 2; count <= 40; count++) {
      const shades = soldShades(count);
      const even = Array.from({ length: count }, (_, step) => step / (count - 1));
      expect([...shades].sort((a, b) => a - b)).toEqual(even);
      // With five or more, two funds sold one after the other are at least a third of the way apart.
      const gaps = shades.slice(1).map((shade, index) => Math.abs(shade - (shades[index] ?? 0)));
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
    }
  });

  it("follow the order of the sales, and the fund order for two sold on one date", () => {
    expect(read(fund("A", "SKC"), fund("B", "SCx"), fund("H", "SKK"))).toMatchObject({
      B: "gray 0.00",
      A: "gray 1.00",
    });
    expect(read(fund("A", "SCx"), fund("B", "SCx"), fund("H", "SKK"))).toMatchObject({
      A: "gray 0.00",
      B: "gray 1.00",
    });
    // A fund sold twice counts at its last sale.
    expect(read(fund("A", "SCRC"), fund("B", "SKCx"))).toEqual({ B: "gray 0.00", A: "gray 1.00" });
  });

  it("are given to a closed fund whose sale the history does not record", () => {
    const { isin, status } = fund("A", "SC");
    expect(read({ isin, status }, fund("B", "SC"), { isin: "H", status: "active" })).toMatchObject({
      A: "gray 1.00",
      B: "gray 0.00",
      H: "1 of 1",
    });
  });
});

describe("every history", () => {
  const history = fc
    .array(fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }), { minLength: 1, maxLength: 24 })
    .map((rows) =>
      rows.map((held, index): History => {
        const actions = held.map((now, at) => {
          const before = at > 0 && held[at - 1] === true;
          const ever = held.slice(0, at).includes(true);
          if (now) return before ? "Keep" : ever ? "Reopen" : at === 0 ? "Start" : "Add";
          return before ? "Close" : ever ? "Closed" : null;
        });
        return { isin: `F${String(index)}`, status: held.at(-1) === true ? "active" : "closed", actions };
      }),
    );

  it("colors every held fund from the set for their number, once each, and grays every sold one", async () => {
    await fc.assert(
      fc.property(history, (funds) => {
        const colors = fundColors(funds);
        const held = funds.filter(({ status }) => status === "active");
        for (const entry of funds) expect(colors.get(entry.isin)?.kind).toBe(held.includes(entry) ? "held" : "sold");
        expect(held.map(({ isin }) => colors.get(isin))).toEqual(
          held.map((_, index) => ({ kind: "held", of: held.length, slot: index + 1 })),
        );
      }),
    );
  });
});

describe("statements that arrive out of order", () => {
  /** What the bank's statement at `index` lists: every fund held at it. */
  const statementAt = (ledger: LedgerState, index: number): StatementInput => {
    const snapshot = ledger.snapshots[index];
    if (snapshot === undefined) throw new Error("No such statement.");
    const funds = ledger.funds.flatMap(({ isin, fullName }) => {
      const holding = snapshot.holdings[isin];
      return holding?.status === "active" ? [{ isin, name: fullName, marketValue: holding.value }] : [];
    });
    return { funds, fundsSubtotal: snapshot.fundsSubtotal };
  };

  it("give the colors the same statements give in order", () => {
    // Four funds: one is sold on the fifth statement, the one that also brings a new fund.
    const inOrder = demoLedger("different");
    const from = 2;
    // First only the statements from the third on, as a person who starts late records them.
    let late: LedgerState = EMPTY_LEDGER;
    for (let index = from; index < inOrder.snapshots.length; index++) {
      const snapshot = inOrder.snapshots[index];
      if (snapshot === undefined) throw new Error("No such statement.");
      const commands = decisionsFor(snapshot, []).map((command): FundCommand => {
        const opening = snapshot.holdings[command.isin]?.netInvested;
        return index === from && opening !== undefined
          ? { ...command, action: "Start", openingNetInvested: opening, moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS }
          : command;
      });
      const applied = applyImport(late, statementAt(inOrder, index), snapshot.date, commands, "late");
      if (!applied.ok) throw new Error(JSON.stringify(applied.issues));
      late = applied.state;
    }
    // Then the two before them.
    const first = inOrder.snapshots[from];
    if (first === undefined) throw new Error("No such statement.");
    const earlier = inOrder.snapshots.slice(0, from).map((snapshot, index) => ({
      date: snapshot.date,
      statement: statementAt(inOrder, index),
      commands: decisionsFor(snapshot, []),
    }));
    let filled = late;
    for (const step of insertionSteps(late, earlier, decisionsFor(first, []))) {
      const inserted = insertStatement(filled, step, "filled");
      if (!inserted.ok) throw new Error(inserted.messages.join(" "));
      filled = inserted.state;
    }
    const colorsOf = (ledger: LedgerState) => [...fundColors(overviewFromLedger(ledger, "demo").funds)].sort();
    expect(filled.snapshots).toHaveLength(inOrder.snapshots.length);
    expect(colorsOf(filled)).toEqual(colorsOf(inOrder));
    expect(colorsOf(inOrder).map(([, color]) => shown(color))).toContain("gray 0.00");
  });
});

describe("the sample portfolios", () => {
  const byName = (variant: Parameters<typeof demoPortfolio>[0]): Record<string, string> => {
    const { funds } = demoPortfolio(variant);
    const colors = fundColors(funds);
    return Object.fromEntries(funds.map((entry) => [entry.name, shown(colors.get(entry.isin))]));
  };

  it("give the default sample the eight colors for eight funds and two grays", () => {
    expect(byName("typical")).toEqual({
      "Global Equity": "1 of 8",
      "Tech Growth": "gray 0.00",
      "Emerging Markets": "2 of 8",
      "Euro Bonds": "3 of 8",
      "Clean Energy": "4 of 8",
      "Global Small Caps": "5 of 8",
      "Listed Property": "gray 1.00",
      "Short-Term Bonds": "6 of 8",
      Gold: "7 of 8",
      "AI and Robotics": "8 of 8",
    });
  });

  it("remember the answer for one list of funds", () => {
    const { funds } = demoPortfolio("many");
    expect(fundColors(funds)).toBe(fundColors(funds));
  });
});
