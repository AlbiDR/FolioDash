import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import type { FundColor } from "../../../presentation/fund-color";
import { type LedgerState, EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { prepareBackfill } from "../../../../../core/statements/backfill";
import { type FundCommand, type StatementInput, applyImport } from "../../../../../core/statements/import-plan";
import { decisionsFor } from "../../../../../core/statements/statement-change";
import { demoLedger, demoPortfolio } from "../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import type { OverviewFund } from "./overview-model";
import { FUND_COLOR_SLOTS, fundColors, soldShades } from "./fund-colors";

type History = Pick<OverviewFund, "isin" | "status" | "actions">;
const ACTIONS = { S: "Start", A: "Add", K: "Keep", C: "Close", R: "Reopen", x: "Closed", ".": null } as const;

/** A fund from one letter a statement: S or A bought, K kept, C sold, x still sold, R bought again, a dot before it. */
function fund(isin: string, letters: string): History {
  const actions = letters.split("").map((letter) => ACTIONS[letter as keyof typeof ACTIONS]);
  const last = actions.at(-1);
  return { isin, status: last === "Close" || last === "Closed" ? "closed" : "active", actions };
}

const shown = (color: FundColor | undefined): string =>
  color === undefined ? "none" : color.kind === "held" ? String(color.slot) : `gray ${color.shade.toFixed(2)}`;
const read = (...funds: History[]): Record<string, string> =>
  Object.fromEntries([...fundColors(funds)].map(([isin, color]) => [isin, shown(color)]));

describe("the colors of held funds", () => {
  it("are taken in order when funds first appear, on a single statement too", () => {
    expect(read(fund("A", "S"), fund("B", "S"), fund("C", "S"))).toEqual({ A: "1", B: "2", C: "3" });
    expect(read(fund("A", "SKK"), fund("B", "..A"), fund("C", ".AK"))).toEqual({ A: "1", B: "3", C: "2" });
    expect(read()).toEqual({});
  });

  it("stay as they are when another fund is sold", () => {
    expect(read(fund("A", "SK"), fund("B", "SK"), fund("C", "SK"))).toMatchObject({ A: "1", C: "3" });
    expect(read(fund("A", "SKK"), fund("B", "SKC"), fund("C", "SKK"))).toEqual({ A: "1", B: "gray 0.00", C: "3" });
  });

  it("are free for the next new fund after a sale, already on the statement that records both", () => {
    expect(read(fund("A", "SCxx"), fund("B", "SKKK"), fund("C", "..AK"))).toMatchObject({ B: "2", C: "1" });
    expect(read(fund("A", "SC"), fund("B", "SK"), fund("C", ".A"))).toMatchObject({ B: "2", C: "1" });
  });

  it("come back to a fund bought again when its old color is free", () => {
    expect(read(fund("A", "SCxR"), fund("B", "SKKK"))).toEqual({ A: "1", B: "2" });
    // Even beside a new fund on the same statement, whatever their order.
    expect(read(fund("N", "...A"), fund("A", "SCxR"), fund("B", "SKKK"))).toEqual({ N: "3", A: "1", B: "2" });
  });

  it("are the first free one for a fund bought again when its old color was taken", () => {
    expect(read(fund("A", "SCxR"), fund("B", "SKKK"), fund("N", "..AK"))).toEqual({ A: "3", B: "2", N: "1" });
    // The old color is the one it had last.
    expect(read(fund("A", "SCxRCR"), fund("B", "SKKKKK"), fund("N", "..AKCx"))).toMatchObject({ A: "3", B: "2" });
  });

  it("are shared evenly when more funds are held than there are colors, and never run out", () => {
    const many = Array.from({ length: FUND_COLOR_SLOTS + 2 }, (_, index) => fund(`F${String(index)}`, "SK"));
    const colors = read(...many);
    expect(colors["F14"]).toBe("15");
    expect(colors["F15"]).toBe("1");
    expect(colors["F16"]).toBe("2");
    // A color that comes free is taken before any is shared again.
    const withSale = [...many.slice(0, 4), fund("F4", "SC"), ...many.slice(5), fund("N", ".A")];
    expect(read(...withSale)).toMatchObject({ N: "5", F5: "6", F15: "1" });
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
      // Held from the first statement on, where B had the first color.
      H: "2",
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

  it("colors every held fund, grays every sold one, and shares a color only when all are in use", async () => {
    await fc.assert(
      fc.property(history, (funds) => {
        const colors = fundColors(funds);
        const slots = funds.flatMap((entry) => {
          const color = colors.get(entry.isin);
          expect(color?.kind).toBe(entry.status === "active" ? "held" : "sold");
          return color?.kind === "held" ? [color.slot] : [];
        });
        const inUse = new Set(slots);
        expect(slots.every((slot) => slot >= 1 && slot <= FUND_COLOR_SLOTS)).toBe(true);
        if (funds.length <= FUND_COLOR_SLOTS) expect(inUse.size).toBe(slots.length);
      }),
    );
  });

  it("never changes the color of a fund that stays held when a statement is added", async () => {
    await fc.assert(
      fc.property(history, (funds) => {
        const earlier = fundColors(
          funds.map(({ isin, actions = [] }): History => {
            const kept = actions.slice(0, -1);
            const last = kept.at(-1) ?? null;
            return { isin, status: last === null || last.startsWith("Close") ? "closed" : "active", actions: kept };
          }),
        );
        const now = fundColors(funds);
        for (const { isin, actions = [] } of funds)
          if (actions.at(-1) === "Keep") expect(now.get(isin)).toEqual(earlier.get(isin));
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
          ? { ...command, action: "Start", openingNetInvested: opening }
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
    const filled = prepareBackfill(late, earlier, decisionsFor(first, []), "filled");
    if (!filled.ok) throw new Error(filled.message);
    const colorsOf = (ledger: LedgerState) => [...fundColors(overviewFromLedger(ledger, "demo").funds)].sort();
    expect(filled.ledger.snapshots).toHaveLength(inOrder.snapshots.length);
    expect(colorsOf(filled.ledger)).toEqual(colorsOf(inOrder));
    expect(colorsOf(inOrder).map(([, color]) => shown(color))).toContain("gray 0.00");
  });
});

describe("the sample portfolios", () => {
  const byName = (variant: Parameters<typeof demoPortfolio>[0]): Record<string, string> => {
    const { funds } = demoPortfolio(variant);
    const colors = fundColors(funds);
    return Object.fromEntries(funds.map((entry) => [entry.name, shown(colors.get(entry.isin))]));
  };

  it("give the default sample eight colors and two grays", () => {
    expect(byName("typical")).toEqual({
      "Global Equity": "1",
      "Tech Growth": "gray 0.00",
      "Emerging Markets": "3",
      "Euro Bonds": "4",
      // Took the color Tech Growth left, sold, and got it back when it was bought again.
      "Clean Energy": "2",
      "Global Small Caps": "5",
      "Listed Property": "gray 1.00",
      "Short-Term Bonds": "7",
      Gold: "8",
      "AI and Robotics": "6",
    });
  });

  it("remember the answer for one list of funds", () => {
    const { funds } = demoPortfolio("many");
    expect(fundColors(funds)).toBe(fundColors(funds));
  });
});
