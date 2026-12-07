// A synthetic one-statement-per-month history for golden reporting tests. Every statement goes
// through the production importer, so lifecycle and cash rules are the real ones.
import { type FundCommand, applyImport } from "../../../src/core/statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../../../src/core/portfolio/ledger";
import { command, date, euros, fundStatement, syntheticIsin } from "../ledger-builders";

export const FUND_A = syntheticIsin("GOLDA");
export const FUND_B = syntheticIsin("GOLDB");
export const FUND_C = syntheticIsin("GOLDC");

type Step = readonly [date: string, values: Readonly<Record<string, number>>, commands: readonly FundCommand[]];

const keep = (code: string, extra: Partial<FundCommand> = {}): FundCommand => command(code, "Keep", extra);
const act = command;

/** Covers deposits, a partial sale, a missing month, a mid-month export, a new fund, a sale, a reopening and a late December. */
const STEPS: readonly Step[] = [
  [
    "2024-01-31",
    { [FUND_A]: 1000, [FUND_B]: 500 },
    [
      act(FUND_A, "Start", { openingNetInvested: euros(950) }),
      act(FUND_B, "Start", { openingNetInvested: euros(520) }),
    ],
  ],
  ["2024-02-29", { [FUND_A]: 1030, [FUND_B]: 560 }, [keep(FUND_A), keep(FUND_B, { moneyIn: euros(50) })]],
  ["2024-03-28", { [FUND_A]: 1015, [FUND_B]: 548 }, [keep(FUND_A), keep(FUND_B)]],
  ["2024-04-30", { [FUND_A]: 1160, [FUND_B]: 551 }, [keep(FUND_A, { moneyIn: euros(100) }), keep(FUND_B)]],
  ["2024-06-14", { [FUND_A]: 1180, [FUND_B]: 540 }, [keep(FUND_A), keep(FUND_B)]],
  [
    "2024-07-31",
    { [FUND_A]: 1110, [FUND_B]: 555, [FUND_C]: 300 },
    [keep(FUND_A, { moneyOut: euros(80) }), keep(FUND_B), act(FUND_C, "Add", { moneyIn: euros(300) })],
  ],
  ["2024-08-30", { [FUND_A]: 1125, [FUND_B]: 562, [FUND_C]: 296 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  [
    "2024-09-30",
    { [FUND_A]: 1140, [FUND_C]: 310 },
    [keep(FUND_A), act(FUND_B, "Close", { moneyOut: euros(575) }), keep(FUND_C)],
  ],
  ["2024-10-31", { [FUND_A]: 1120, [FUND_C]: 305 }, [keep(FUND_A), act(FUND_B, "Closed"), keep(FUND_C)]],
  ["2024-11-29", { [FUND_A]: 1175, [FUND_C]: 318 }, [keep(FUND_A), act(FUND_B, "Closed"), keep(FUND_C)]],
  [
    "2024-12-27",
    { [FUND_A]: 1190, [FUND_C]: 420 },
    [keep(FUND_A), act(FUND_B, "Closed"), keep(FUND_C, { moneyIn: euros(100) })],
  ],
  ["2025-01-10", { [FUND_A]: 1185, [FUND_C]: 421 }, [keep(FUND_A), act(FUND_B, "Closed"), keep(FUND_C)]],
  ["2025-02-28", { [FUND_A]: 1210, [FUND_C]: 430 }, [keep(FUND_A), act(FUND_B, "Closed"), keep(FUND_C)]],
  [
    "2025-03-31",
    { [FUND_A]: 1195, [FUND_B]: 200, [FUND_C]: 426 },
    [keep(FUND_A), act(FUND_B, "Reopen", { moneyIn: euros(200) }), keep(FUND_C)],
  ],
  ["2025-04-30", { [FUND_A]: 1230, [FUND_B]: 206, [FUND_C]: 433 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2025-05-30", { [FUND_A]: 1250, [FUND_B]: 209, [FUND_C]: 440 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  [
    "2025-06-30",
    { [FUND_A]: 1240, [FUND_B]: 260, [FUND_C]: 438 },
    [keep(FUND_A), keep(FUND_B, { moneyIn: euros(50) }), keep(FUND_C)],
  ],
  ["2025-07-31", { [FUND_A]: 1268, [FUND_B]: 264, [FUND_C]: 445 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2025-08-29", { [FUND_A]: 1262, [FUND_B]: 266, [FUND_C]: 441 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2025-09-30", { [FUND_A]: 1290, [FUND_B]: 270, [FUND_C]: 452 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  [
    "2025-10-31",
    { [FUND_A]: 1185, [FUND_B]: 272, [FUND_C]: 455 },
    [keep(FUND_A, { moneyOut: euros(120) }), keep(FUND_B), keep(FUND_C)],
  ],
  ["2025-11-28", { [FUND_A]: 1201, [FUND_B]: 276, [FUND_C]: 461 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2025-12-31", { [FUND_A]: 1222, [FUND_B]: 279, [FUND_C]: 466 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2026-01-30", { [FUND_A]: 1240, [FUND_B]: 281, [FUND_C]: 470 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
  ["2026-02-27", { [FUND_A]: 1236, [FUND_B]: 285, [FUND_C]: 474 }, [keep(FUND_A), keep(FUND_B), keep(FUND_C)]],
];

/** The golden monthly ledger, built through the importer one statement at a time. */
export function monthlyGoldenLedger(): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [on, values, commands] of STEPS) {
    const result = applyImport(
      state,
      fundStatement(Object.entries(values), "Golden"),
      date(on),
      [...commands],
      `golden-${on}`,
    );
    if (!result.ok) throw new Error(`${on}: ${JSON.stringify(result.issues)}`);
    state = result.state;
  }
  return state;
}
