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
import { memoizeLast } from "../../shared/memo";
import { overviewFromLedger } from "../session/overview-from-ledger";
import type { StatementUnits } from "../../../../core/portfolio/share-price";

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

/** The identifier of each code, found once: it is asked for again for every fund of every statement. */
const isins = new Map<string, string>();

/** A valid ISIN built from a short code, so demo identifiers pass the same check as real ones. */
function demoIsin(code: string): string {
  const known = isins.get(code);
  if (known !== undefined) return known;
  const body = `XS${code.padEnd(9, "0")}`;
  for (let digit = 0; digit < 10; digit++) {
    const isin = parseIsin(`${body}${String(digit)}`);
    if (isin === null) continue;
    isins.set(code, isin);
    return isin;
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

/** A fund's own rise and fall at `index`, between -1 and 1: a steady wave, or an uneven one. */
function swingAt(spec: DemoFundSpec, index: number): number {
  if (spec.uneven === undefined) return Math.sin(index * 1.7);
  const phase = spec.code.charCodeAt(spec.code.length - 1);
  return (Math.sin(index * 1.7 + phase) + Math.sin(index * 0.73 + 2 * phase) + Math.sin(index * 3.1 + 3 * phase)) / 2.4;
}

/** How a fund's value moves from `from` to `index`: its steady growth, its own swing and its share of the market. */
function growthFactor(spec: DemoFundSpec, from: number, index: number): number {
  // An uneven fund is priced by the date alone, whenever it was paid into; the others keep their recorded figures.
  const market = (at: number): number => 1 + (spec.marketExposure ?? 0) * (marketAt(at) - 1);
  const marketChange =
    spec.uneven === undefined
      ? 1 + (spec.marketExposure ?? 0) * (marketAt(index) / marketAt(from) - 1)
      : market(index) / market(from);
  return (1 + spec.monthlyGrowth) ** (index - from) * (1 + (spec.swing ?? 0) * swingAt(spec, index)) * marketChange;
}

/** The payments in or out that fell due after the statement at `previous` and up to the one at `month`. */
function flowsDue(spec: DemoFundSpec, previous: number, month: number): readonly DemoFlow[] {
  return (spec.flows ?? []).filter((flow) => flow.month > previous && flow.month <= month);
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
  recorded: (statement: DemoStatement) => void,
): LedgerState {
  let ledger = EMPTY_LEDGER;
  let previous = -Infinity;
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
      const due = spec === undefined ? [] : flowsDue(spec, previous, month);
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
    previous = month;
    recorded({ date, statement, commands });
  });
  return ledger;
}

/** One statement of a demo history as it was recorded: what the sheet listed and what was decided about each fund. */
export interface DemoStatement {
  readonly date: IsoDate;
  readonly statement: StatementInput;
  readonly commands: readonly FundCommand[];
}

interface DemoSetup {
  readonly specs: readonly DemoFundSpec[];
  readonly dates: readonly IsoDate[];
  readonly monthsAt?: (index: number) => number;
  readonly cadence?: StatementCadence;
}

/** The funds and dates behind a demo variant. */
function setupOf(variant: DemoVariant): DemoSetup | null {
  switch (variant) {
    case "typical": {
      // Five years of monthly statements. The earlier months hold up to five extra days each, one stretch a statement
      // every week, the last months early-month statements and the last three one every second day, so no feature is
      // hidden (the owner develops against this portfolio).
      const { dates, months } = denseRecentDates(60, 2022, 5, 3, {
        mostScattered: 5,
        weeklyFrom: 28,
        weeklyUntil: 33,
      });
      return { specs: TYPICAL, dates, monthsAt: (index) => months[index] ?? index, cadence: "valuation-date" };
    }
    case "single":
      return {
        specs: [
          {
            ...GLOBAL_EQUITY,
            flows: [
              { month: 2, amount: 1800 },
              { month: 4, amount: -900 },
            ],
          },
        ],
        dates: statementDates(6, 2025),
      };
    case "many":
      return { specs: MANY, dates: statementDates(10, 2025) };
    case "different":
      return { specs: DIFFERENT, dates: statementDates(9, 2025) };
    case "long":
      return { specs: LONG, dates: statementDates(30, 2025) };
    case "frequent":
      return {
        specs: FREQUENT,
        dates: weeklyDates(70),
        monthsAt: (index) => (index * 7) / 30.4,
        cadence: "valuation-date",
      };
    case "empty":
      return null;
  }
}

interface DemoHistory {
  readonly ledger: LedgerState;
  readonly statements: readonly DemoStatement[];
}

/** A variant's whole history, recorded once: demo mode asks for it for the sheet, the checkpoints and every fund's prices. */
const historyOf = memoizeLast((variant: DemoVariant): DemoHistory => {
  const setup = setupOf(variant);
  if (setup === null) return { ledger: EMPTY_LEDGER, statements: [] };
  const statements: DemoStatement[] = [];
  const ledger = ledgerFor(setup.specs, setup.dates, setup.monthsAt, setup.cadence, (statement) =>
    statements.push(statement),
  );
  return { ledger, statements };
});

/** The synthetic ledger behind a demo variant, built by the real ledger rules. */
export function demoLedger(variant: DemoVariant): LedgerState {
  return historyOf(variant).ledger;
}

/** The same history as the statements it was recorded from, oldest first, for an account that has to hold them. */
export function demoStatements(variant: DemoVariant): readonly DemoStatement[] {
  return historyOf(variant).statements;
}

/** What one share cost when the fund was bought at `month`: a price drawn from its code, moved as the fund's own growth. */
function demoPriceAt(spec: DemoFundSpec, month: number): number {
  let codes = 0;
  for (let index = 0; index < spec.code.length; index++) codes += spec.code.charCodeAt(index);
  return (8 + (codes % 40)) * growthFactor(spec, spec.startIndex, month);
}

/**
 * The shares held after the statement at `month`. They change only when money does: a purchase or a part-sale trades them
 * at the price the shares already held have that day, and any other statement keeps the count as it was.
 */
function sharesAt(spec: DemoFundSpec, held: string | undefined, previous: number, month: number): string {
  const value = valueAt(spec, month);
  if (held === undefined) return (value / demoPriceAt(spec, month)).toFixed(3);
  const due = flowsDue(spec, previous, month);
  if (due.length === 0) return held;
  const paid = due.reduce((sum, flow) => sum + flow.amount, 0);
  return ((Number(held) * value) / (value - paid)).toFixed(3);
}

/**
 * The units a demo statement lists (FD-034), as a bank statement would, to three places. The demo's value per share is
 * then read from them through the same path as a person's statements.
 */
export function demoUnits(variant: DemoVariant): StatementUnits[] {
  const setup = setupOf(variant);
  if (setup === null) return [];
  let held = new Map<string, string>();
  let previous = -Infinity;
  return setup.dates.map((date, index) => {
    const month = setup.monthsAt?.(index) ?? index;
    const listed = setup.specs.filter((spec) => isListed(spec, month) && valueAt(spec, month) > 0);
    // Only what this statement lists is carried on, so a fund bought again after a sale starts from a new count.
    held = new Map(listed.map((spec) => [spec.code, sharesAt(spec, held.get(spec.code), previous, month)]));
    previous = month;
    return {
      date,
      units: Object.fromEntries(listed.map((spec) => [demoIsin(spec.code), held.get(spec.code) ?? ""])),
      costs: Object.fromEntries(
        listed.map((spec) => [demoIsin(spec.code), demoPriceAt(spec, spec.startIndex).toFixed(2)]),
      ),
    };
  });
}

export function demoPortfolio(variant: DemoVariant): OverviewModel {
  return overviewFromLedger(demoLedger(variant), "demo", demoUnits(variant));
}

export function demoVariantFrom(search: string): DemoVariant {
  const requested = new URLSearchParams(search).get("demo");
  return DEMO_VARIANTS.find((entry) => entry.id === requested)?.id ?? "typical";
}
