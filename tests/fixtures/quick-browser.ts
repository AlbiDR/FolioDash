// Local browser harness: all funds, amounts and ledgers are synthetic.
import { h, render } from "preact";
import { applyImport, type FundCommand, type StatementInput } from "../../src/core/statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../../src/core/portfolio/ledger";
import { parseIsoDate, type IsoDate } from "../../src/core/values/iso-date";
import { toEuroCents, ZERO_CENTS, type EuroCents } from "../../src/core/values/money";
import { CashQuestions } from "../../src/interfaces/web/features/import/cash-questions";
import { PrivacyProvider } from "../../src/interfaces/web/presentation/privacy/privacy";

const A = "US0378331005";
const B = "AU0000XVGZA3";
const N = "US5949181045";

function euros(value: number): EuroCents {
  const cents = toEuroCents(Math.round(value * 100));
  if (cents === null) throw new Error("Invalid synthetic amount");
  return cents;
}
function day(text: string): IsoDate {
  const date = parseIsoDate(text);
  if (date === null) throw new Error("Invalid synthetic date");
  return date;
}
function statement(funds: readonly (readonly [string, number])[]): StatementInput {
  const listed = funds.map(([isin, value]) => ({
    isin,
    name: `Synthetic ${isin.slice(0, 4)}`,
    marketValue: euros(value),
  }));
  return { funds: listed, fundsSubtotal: euros(funds.reduce((sum, fund) => sum + fund[1], 0)) };
}
const command = (isin: string, action: FundCommand["action"], extra: Partial<FundCommand> = {}): FundCommand => ({
  isin,
  action,
  moneyIn: ZERO_CENTS,
  moneyOut: ZERO_CENTS,
  comment: "",
  ...extra,
});

/** Two recorded days with funds A and B, the second a Keep, so the next statement is a routine one. */
function history(): LedgerState {
  const first = applyImport(
    EMPTY_LEDGER,
    statement([
      [A, 1000],
      [B, 500],
    ]),
    day("2026-11-27"),
    [command(A, "Start", { openingNetInvested: euros(900) }), command(B, "Start", { openingNetInvested: euros(450) })],
    "synthetic-1",
    "valuation-date",
  );
  if (!first.ok) throw new Error(JSON.stringify(first.issues));
  const second = applyImport(
    first.state,
    statement([
      [A, 1004],
      [B, 503],
    ]),
    day("2026-11-28"),
    [command(A, "Keep"), command(B, "Keep")],
    "synthetic-2",
    "valuation-date",
  );
  if (!second.ok) throw new Error(JSON.stringify(second.issues));
  return second.state;
}

let recorded: LedgerState | null = null;
const root = document.getElementById("root");
if (root === null) throw new Error("Synthetic mount missing");
const ledger = history();

/** "routine": the same two funds. "new-fund": a third fund appears, so the full review is needed. */
function mount(kind: "routine" | "new-fund"): void {
  recorded = null;
  render(null, root as HTMLElement);
  const input =
    kind === "routine"
      ? statement([
          [A, 1010],
          [B, 507],
        ])
      : statement([
          [A, 1010],
          [B, 507],
          [N, 300],
        ]);
  render(
    h(PrivacyProvider, {
      hidden: false,
      children: h(CashQuestions, {
        statement: { ...input, categories: [], total: null, adjustments: [] },
        date: day("2026-11-29"),
        ledger,
        cadence: "valuation-date",
        createRevision: () => "synthetic-3",
        onRecord: (next) => {
          recorded = next;
        },
      }),
    }),
    root as HTMLElement,
  );
}

Object.assign(window, {
  syntheticQuick: {
    mount,
    recorded: () => recorded !== null,
    /** The recorded statement, reduced to what the audit asserts. */
    latest: () => {
      const snapshot = recorded?.snapshots.at(-1);
      return snapshot === undefined
        ? null
        : {
            date: snapshot.date,
            count: recorded?.snapshots.length ?? 0,
            holdings: Object.fromEntries(
              Object.entries(snapshot.holdings).map(([isin, holding]) => [
                isin,
                { action: holding.action, moneyIn: Number(holding.moneyIn), moneyOut: Number(holding.moneyOut) },
              ]),
            ),
          };
    },
    isins: { A, B, N },
  },
});
try {
  mount("routine");
} catch (error: unknown) {
  root.textContent = `Synthetic setup error: ${error instanceof Error ? error.message : "unknown"}`;
}
