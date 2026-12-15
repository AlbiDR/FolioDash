// Local browser harness: all funds, amounts and ledgers are synthetic.
import { h, render } from "preact";
import { applyImport, type FundCommand, type StatementInput } from "../../src/core/statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../../src/core/portfolio/ledger";
import { CashQuestions } from "../../src/interfaces/web/features/import/cash-questions";
import { PrivacyProvider } from "../../src/interfaces/web/presentation/privacy/privacy";
import { command, date as day, euros } from "./ledger-builders";
import { showSetupError, syntheticRoot } from "./browser-harness";

const A = "US0378331005";
const B = "AU0000XVGZA3";
const C = "US5949181045";
const E = "US0231351067";

function statement(funds: readonly (readonly [string, string, number])[]): StatementInput {
  const listed = funds.map(([isin, name, value]) => ({ isin, name, marketValue: euros(value) }));
  return { funds: listed, fundsSubtotal: euros(funds.reduce((sum, fund) => sum + fund[2], 0)) };
}

function record(
  state: LedgerState,
  input: StatementInput,
  date: string,
  commands: FundCommand[],
  revision: string,
): LedgerState {
  const result = applyImport(state, input, day(date), commands, revision);
  if (!result.ok) throw new Error(`Synthetic ledger setup failed: ${JSON.stringify(result.issues)}`);
  return result.state;
}

function start(): void {
  // January: four funds. February: Synthetic Fund C is fully sold and stays closed until the statement under review.
  let ledger = record(
    EMPTY_LEDGER,
    statement([
      [A, "Synthetic Fund A", 1000],
      [B, "Synthetic Fund B", 500],
      [C, "Synthetic Fund C", 300],
      [E, "Synthetic Fund E", 800],
    ]),
    "2026-01-31",
    [
      command(A, "Start", { openingNetInvested: euros(900) }),
      command(B, "Start", { openingNetInvested: euros(450) }),
      command(C, "Start", { openingNetInvested: euros(250) }),
      command(E, "Start", { openingNetInvested: euros(700) }),
    ],
    "synthetic-1",
  );
  ledger = record(
    ledger,
    statement([
      [A, "Synthetic Fund A", 1010],
      [B, "Synthetic Fund B", 510],
      [E, "Synthetic Fund E", 810],
    ]),
    "2026-02-28",
    [command(A, "Keep"), command(B, "Keep"), command(E, "Keep"), command(C, "Close", { moneyOut: euros(310) })],
    "synthetic-2",
  );
  // March under review: A is absent, B is listed at zero, C reappears, E continues.
  const march = statement([
    [B, "Synthetic Fund B", 0],
    [C, "Synthetic Fund C", 500],
    [E, "Synthetic Fund E", 820],
  ]);
  let recorded: LedgerState | null = null;
  const root = syntheticRoot();
  render(
    h(PrivacyProvider, {
      hidden: false,
      children: h(CashQuestions, {
        statement: { ...march, categories: [], total: null, adjustments: [] },
        date: day("2026-03-31"),
        ledger,
        createRevision: () => "synthetic-3",
        workbookId: undefined,
        onRecord: (next) => {
          recorded = next;
        },
      }),
    }),
    root,
  );
  Object.assign(window, {
    syntheticSale: {
      recorded: () => recorded !== null,
      /** The recorded March holdings, reduced to what the audit asserts. */
      march: () => {
        const holdings = recorded?.snapshots.find((snapshot) => snapshot.date === "2026-03-31")?.holdings;
        return holdings === undefined
          ? null
          : Object.fromEntries(
              Object.entries(holdings).map(([isin, holding]) => [
                isin,
                {
                  action: holding.action,
                  status: holding.status,
                  value: Number(holding.value),
                  moneyOut: Number(holding.moneyOut),
                  moneyIn: Number(holding.moneyIn),
                },
              ]),
            );
      },
      /** What the recorded statement holds in total, summed independently of the screen, for checking the running summary against it. */
      marchInvested: () => {
        const holdings = recorded?.snapshots.find((snapshot) => snapshot.date === "2026-03-31")?.holdings;
        return holdings === undefined
          ? null
          : Object.values(holdings).reduce((sum, holding) => sum + Number(holding.netInvested), 0);
      },
      isins: { A, B, C, E },
      snapshots: () => recorded?.snapshots.length ?? ledger.snapshots.length,
    },
  });
}
try {
  start();
} catch (error: unknown) {
  showSetupError(error);
}
