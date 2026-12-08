import {
  type FundCommand,
  type StatementInput,
  applyImport,
  planImport,
} from "../../../../core/statements/import-plan";
import { type IsoDate, fromSpreadsheetSerial, toIsoDate, toSpreadsheetSerial } from "../../../../core/values/iso-date";
import { parseIsin } from "../../../../core/values/isin";
import { EMPTY_LEDGER, type LedgerState, type StatementCadence } from "../../../../core/portfolio/ledger";
import { type EuroCents, ZERO_CENTS, toEuroCents } from "../../../../core/values/money";
import type { OverviewModel } from "../../features/overview/model/overview-model";
import { overviewFromLedger } from "../session/overview-from-ledger";

/**
 * Synthetic portfolios for developing the screens. Each one is recorded through
 * the real ledger rules and shown through the real metrics, so the demo uses the
 * same path as a user's data. It holds no real names, amounts or identifiers.
 */
export type DemoVariant = "typical" | "single" | "many" | "different" | "long" | "frequent" | "empty";

export const DEMO_VARIANTS: readonly { readonly id: DemoVariant; readonly label: string }[] = [
  { id: "typical", label: "Typical, funds added and closed" },
  { id: "single", label: "One fund" },
  { id: "many", label: "Twelve funds" },
  { id: "different", label: "A completely different set" },
  { id: "long", label: "Three years of history" },
  { id: "frequent", label: "A statement every week" },
  { id: "empty", label: "No statements yet" },
];

interface DemoFundSpec {
  readonly name: string;
  readonly code: string;
  readonly startIndex: number;
  /** Last statement the fund is listed on, or null while it is still held. It is closed on the next one. */
  readonly endIndex: number | null;
  readonly startValue: number;
  readonly monthlyGrowth: number;
  readonly invested: number;
  /** A repeating rise and fall around the steady growth, so a long history has months of different sizes and signs. */
  readonly swing?: number;
  readonly marketExposure?: number;
}

function cents(value: number): EuroCents {
  const result = toEuroCents(Math.round(value * 100));
  if (result === null) throw new Error("demo amount out of range");
  return result;
}

/** A valid ISIN built from a short code, so demo identifiers pass the same check as real ones. */
function demoIsin(code: string): string {
  const body = `XS${code.padEnd(9, "0")}`;
  for (let digit = 0; digit < 10; digit++) {
    const isin = parseIsin(`${body}${String(digit)}`);
    if (isin !== null) return isin;
  }
  throw new Error("no valid check digit");
}

function statementDates(count: number, firstYear: number): IsoDate[] {
  return Array.from({ length: count }, (_, index) => {
    const date = toIsoDate(firstYear + Math.floor(index / 12), (index % 12) + 1, 15);
    if (date === null) throw new Error("demo date out of range");
    return date;
  });
}

/** Shared synthetic market with a correction, a recovery and a smaller later setback. */
function marketAt(index: number): number {
  const correction = 0.19 * Math.exp(-(((index - 12) / 4) ** 2));
  const setback = 0.12 * Math.exp(-(((index - 29) / 3) ** 2));
  return 1 + 0.035 * Math.sin(index / 3) - correction - setback;
}

function valueAt(spec: DemoFundSpec, index: number): number {
  const marketChange = marketAt(index) / marketAt(spec.startIndex) - 1;
  return (
    spec.startValue *
    (1 + spec.monthlyGrowth) ** (index - spec.startIndex) *
    (1 + (spec.swing ?? 0) * Math.sin(index * 1.7)) *
    (1 + (spec.marketExposure ?? 0) * marketChange)
  );
}

/** A statement every seven days from a Friday, so most months hold four or five and the chart's point interval is a choice. */
function weeklyDates(count: number): IsoDate[] {
  const first = toIsoDate(2025, 1, 3);
  if (first === null) throw new Error("demo date out of range");
  return Array.from({ length: count }, (_, index) => {
    const date = fromSpreadsheetSerial(toSpreadsheetSerial(first) + index * 7, false);
    if (date === null) throw new Error("demo date out of range");
    return date;
  });
}

/**
 * The ledger recorded on `dates`. A fund's start, end and growth are counted in months, so `monthsAt` says how many
 * months a statement is into the history: its position for one statement a month, a quarter of a month per week. The
 * `valuation-date` cadence lets several statements fall in one month, as for a history recorded by valuation date.
 */
function ledgerFor(
  specs: readonly DemoFundSpec[],
  dates: readonly IsoDate[],
  monthsAt: (index: number) => number = (index) => index,
  cadence: StatementCadence = "monthly",
): LedgerState {
  let ledger = EMPTY_LEDGER;
  dates.forEach((date, index) => {
    const month = monthsAt(index);
    const listed = specs.filter(
      (spec) => month >= spec.startIndex && (spec.endIndex === null || month <= spec.endIndex),
    );
    const funds = listed.map((spec) => ({
      isin: demoIsin(spec.code),
      name: spec.name,
      marketValue: cents(valueAt(spec, month)),
    }));
    const subtotal = toEuroCents(funds.reduce((sum, fund) => sum + fund.marketValue, 0));
    if (subtotal === null) throw new Error("demo subtotal out of range");
    const statement: StatementInput = { funds, fundsSubtotal: subtotal };

    const commands = planImport(ledger, statement).map((row): FundCommand => {
      const spec = specs.find((entry) => demoIsin(entry.code) === row.isin);
      const invested = cents(spec?.invested ?? 0);
      const base = { isin: row.isin, moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, comment: "" };
      switch (row.detected) {
        case "Opening":
          return { ...base, action: "Start", openingNetInvested: invested };
        case "New":
          return { ...base, action: "Add", moneyIn: invested };
        case "Missing": {
          // Sold at its last value.
          const last = spec === undefined || spec.endIndex === null ? 0 : valueAt(spec, spec.endIndex);
          return { ...base, action: "Close", moneyOut: cents(last) };
        }
        case "Closed":
          return { ...base, action: "Closed" };
        case "Reappeared":
          return { ...base, action: "Reopen" };
        case "Held":
          return { ...base, action: "Keep" };
      }
    });
    const result = applyImport(ledger, statement, date, commands, `demo-${String(index)}`, cadence);
    if (!result.ok) throw new Error(`demo ledger rejected: ${JSON.stringify(result.issues)}`);
    ledger = result.state;
  });
  return ledger;
}

const GLOBAL_EQUITY: DemoFundSpec = {
  name: "Demo Global Equity",
  code: "DEMOEQ",
  startIndex: 0,
  endIndex: null,
  startValue: 12000,
  monthlyGrowth: 0.008,
  invested: 11000,
};

const TYPICAL: readonly DemoFundSpec[] = [
  { ...GLOBAL_EQUITY, monthlyGrowth: 0.0065, swing: 0.018, marketExposure: 1 },
  {
    name: "Demo Euro Bonds",
    code: "DEMOBD",
    startIndex: 2,
    endIndex: null,
    startValue: 8000,
    monthlyGrowth: 0.002,
    invested: 8000,
    swing: 0.006,
    marketExposure: 0.25,
  },
  {
    name: "Demo Tech Growth",
    code: "DEMOTC",
    startIndex: 0,
    endIndex: 4,
    startValue: 5000,
    monthlyGrowth: 0.015,
    invested: 4500,
    swing: 0.025,
    marketExposure: 1.25,
  },
  {
    name: "Demo Emerging Markets",
    code: "DEMOEM",
    startIndex: 0,
    endIndex: null,
    startValue: 6600,
    monthlyGrowth: -0.003,
    invested: 6800,
    swing: 0.045,
    marketExposure: 1.2,
  },
  {
    name: "Demo Global Small Caps",
    code: "DEMOSC",
    startIndex: 9,
    endIndex: null,
    startValue: 4200,
    monthlyGrowth: 0.004,
    invested: 4200,
    swing: 0.035,
    marketExposure: 1.15,
  },
  {
    name: "Demo Short-Term Bonds",
    code: "DEMOST",
    startIndex: 15,
    endIndex: null,
    startValue: 5900,
    monthlyGrowth: 0.0024,
    invested: 5900,
    swing: 0.004,
    marketExposure: 0.08,
  },
  {
    name: "Demo Listed Infrastructure",
    code: "DEMOIN",
    startIndex: 21,
    endIndex: null,
    startValue: 3600,
    monthlyGrowth: 0.0045,
    invested: 3600,
    swing: 0.021,
    marketExposure: 0.65,
  },
  {
    name: "Demo Quality Dividend",
    code: "DEMODV",
    startIndex: 33,
    endIndex: null,
    startValue: 4700,
    monthlyGrowth: 0.004,
    invested: 4700,
    swing: 0.013,
    marketExposure: 0.7,
  },
];

const LONG: readonly DemoFundSpec[] = [
  {
    name: "Demo Global Equity",
    code: "DEMOEQ",
    startIndex: 0,
    endIndex: null,
    startValue: 12000,
    monthlyGrowth: 0.006,
    invested: 11000,
    swing: 0.03,
  },
  {
    name: "Demo Euro Bonds",
    code: "DEMOBD",
    startIndex: 0,
    endIndex: null,
    startValue: 8000,
    monthlyGrowth: 0.002,
    invested: 8000,
    swing: 0.008,
  },
  {
    name: "Demo Small Caps",
    code: "DEMOSC",
    startIndex: 14,
    endIndex: null,
    startValue: 4000,
    monthlyGrowth: 0.004,
    invested: 3800,
    swing: 0.045,
  },
];

/** Three funds held throughout, recorded every week: the one demo where a month holds several statements. */
const FREQUENT: readonly DemoFundSpec[] = [
  { ...GLOBAL_EQUITY, monthlyGrowth: 0.006, swing: 0.012, marketExposure: 1 },
  {
    name: "Demo Euro Bonds",
    code: "DEMOBD",
    startIndex: 0,
    endIndex: null,
    startValue: 8000,
    monthlyGrowth: 0.002,
    invested: 8000,
    swing: 0.004,
    marketExposure: 0.25,
  },
  {
    name: "Demo Emerging Markets",
    code: "DEMOEM",
    startIndex: 0,
    endIndex: null,
    startValue: 6600,
    monthlyGrowth: -0.002,
    invested: 6800,
    swing: 0.03,
    marketExposure: 1.2,
  },
];

const DIFFERENT: readonly DemoFundSpec[] = [
  {
    name: "Example Property Income",
    code: "EXPRO",
    startIndex: 0,
    endIndex: null,
    startValue: 30000,
    monthlyGrowth: 0.004,
    invested: 28000,
  },
  {
    name: "Example Emerging Markets",
    code: "EXEMK",
    startIndex: 1,
    endIndex: 3,
    startValue: 9000,
    monthlyGrowth: -0.006,
    invested: 9500,
  },
  {
    name: "Example Short Duration",
    code: "EXSHD",
    startIndex: 4,
    endIndex: null,
    startValue: 15000,
    monthlyGrowth: 0.002,
    invested: 15000,
  },
  {
    name: "Example Climate Fund",
    code: "EXCLM",
    startIndex: 5,
    endIndex: null,
    startValue: 6000,
    monthlyGrowth: 0.011,
    invested: 5800,
  },
];

const MANY: readonly DemoFundSpec[] = Array.from({ length: 12 }, (_, index) => ({
  name: `Demo Fund ${String.fromCharCode(65 + index)}`,
  code: `DEMOF${String.fromCharCode(65 + index)}`,
  startIndex: index % 4,
  endIndex: index % 5 === 4 ? 5 : null,
  startValue: 3000 + index * 1500,
  monthlyGrowth: (index % 3) * 0.004 - 0.002,
  invested: 3000 + index * 1400,
}));

/** The synthetic ledger behind a demo variant, built by the real ledger rules. */
export function demoLedger(variant: DemoVariant): LedgerState {
  switch (variant) {
    case "typical":
      return ledgerFor(TYPICAL, statementDates(46, 2023));
    case "single":
      return ledgerFor([GLOBAL_EQUITY], statementDates(6, 2025));
    case "many":
      return ledgerFor(MANY, statementDates(10, 2025));
    case "different":
      return ledgerFor(DIFFERENT, statementDates(9, 2025));
    case "long":
      return ledgerFor(LONG, statementDates(30, 2025));
    case "frequent":
      return ledgerFor(FREQUENT, weeklyDates(70), (index) => (index * 7) / 30.4, "valuation-date");
    case "empty":
      return EMPTY_LEDGER;
  }
}

export function demoPortfolio(variant: DemoVariant): OverviewModel {
  return overviewFromLedger(demoLedger(variant), "demo");
}

export function demoVariantFrom(search: string): DemoVariant {
  const requested = new URLSearchParams(search).get("demo");
  return DEMO_VARIANTS.find((entry) => entry.id === requested)?.id ?? "typical";
}
