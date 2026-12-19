import {
  type FundCommand,
  type StatementInput,
  applyImport,
  planImport,
} from "../../../../core/statements/import-plan";
import type { IsoDate } from "../../../../core/values/iso-date";
import {
  type DemoFlow,
  type DemoFundSpec,
  DIFFERENT,
  FREQUENT,
  GLOBAL_EQUITY,
  LONG,
  MANY,
  TYPICAL,
} from "./demo-funds";
import { denseRecentDates, statementDates, weeklyDates } from "./demo-dates";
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

export const DEMO_VARIANTS: readonly {
  readonly id: DemoVariant;
  readonly label: string;
}[] = [
  { id: "typical", label: "Typical, funds added and closed" },
  { id: "single", label: "One fund" },
  { id: "many", label: "Twelve funds" },
  { id: "different", label: "A completely different set" },
  { id: "long", label: "Three years of history" },
  { id: "frequent", label: "A statement every week" },
  { id: "empty", label: "No statements yet" },
];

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

/** Shared synthetic market with a correction, a recovery and a smaller later setback. */
function marketAt(index: number): number {
  const correction = 0.19 * Math.exp(-(((index - 12) / 4) ** 2));
  const setback = 0.12 * Math.exp(-(((index - 29) / 3) ** 2));
  const dip = 0.09 * Math.exp(-(((index - 47) / 2.5) ** 2));
  return 1 + 0.035 * Math.sin(index / 3) - correction - setback - dip;
}

/** How a fund's value moves from `from` to `index`: its steady growth, its own swing and its share of the market. */
function growthFactor(spec: DemoFundSpec, from: number, index: number): number {
  const marketChange = marketAt(index) / marketAt(from) - 1;
  return (
    (1 + spec.monthlyGrowth) ** (index - from) *
    (1 + (spec.swing ?? 0) * Math.sin(index * 1.7)) *
    (1 + (spec.marketExposure ?? 0) * marketChange)
  );
}

/** The value at `index`: the opening amount grown, plus every payment in or out so far grown from the month it was made. */
function valueAt(spec: DemoFundSpec, index: number): number {
  const paid = (spec.flows ?? [])
    .filter((flow) => flow.month <= index)
    .reduce((sum, flow) => sum + flow.amount * growthFactor(spec, flow.month, index), 0);
  return spec.startValue * growthFactor(spec, spec.startIndex, index) + paid;
}

function isListed(spec: DemoFundSpec, month: number): boolean {
  if (month < spec.startIndex) return false;
  if (spec.endIndex === null || month <= spec.endIndex) return true;
  return spec.reopen !== undefined && month >= spec.reopen.month;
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
  const recorded = new Set<DemoFlow>();
  dates.forEach((date, index) => {
    const month = monthsAt(index);
    const listed = specs.filter((spec) => isListed(spec, month));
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
      const base = {
        isin: row.isin,
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
        comment: "",
      };
      // Payments in or out that fell due since the last statement are recorded on this one, as a person would.
      const due = (spec?.flows ?? []).filter((flow) => flow.month <= month && !recorded.has(flow));
      for (const flow of due) recorded.add(flow);
      const paidIn = cents(due.reduce((sum, flow) => sum + Math.max(flow.amount, 0), 0));
      const paidOut = cents(due.reduce((sum, flow) => sum + Math.max(-flow.amount, 0), 0));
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
          return { ...base, action: "Reopen", moneyIn: row.value };
        case "Held":
          return {
            ...base,
            action: "Keep",
            moneyIn: paidIn,
            moneyOut: paidOut,
          };
      }
    });
    const result = applyImport(ledger, statement, date, commands, `demo-${String(index)}`, cadence);
    if (!result.ok) throw new Error(`demo ledger rejected: ${JSON.stringify(result.issues)}`);
    ledger = result.state;
  });
  return ledger;
}

/**
 * The default demo: five years of monthly statements. The earlier months hold up to five extra days each, one stretch
 * a statement every week, the last months early-month statements and the last three one every second day, so no
 * feature is hidden (the owner develops against this portfolio).
 */
function typicalLedger(): LedgerState {
  const { dates, months } = denseRecentDates(60, 2022, 5, 3, {
    mostScattered: 5,
    weeklyFrom: 28,
    weeklyUntil: 33,
  });
  return ledgerFor(TYPICAL, dates, (index) => months[index] ?? index, "valuation-date");
}

/** The synthetic ledger behind a demo variant, built by the real ledger rules. */
export function demoLedger(variant: DemoVariant): LedgerState {
  switch (variant) {
    case "typical":
      return typicalLedger();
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
