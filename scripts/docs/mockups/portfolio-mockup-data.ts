// Invented history for the Portfolio mockup pictures: no real fund, amount, date or identifier. Month 0 is Jul 2025 and
// month 17 is Dec 2026 (a partial month). Every figure in the picture is derived from this table, so the funds add up to
// the Portfolio value, each gain is value minus net invested, and the month changes and returns agree with each other.

interface FundSpec {
  readonly nickname: string;
  readonly name: string;
  readonly codeBody: string;
  readonly start: number;
  /** Euros paid in, by month. */
  readonly flows: Readonly<Record<number, number>>;
  /** Monthly returns in percent, from the month after `start`. */
  readonly returns: readonly number[];
}

export const MONTH_COUNT = 18;
export const LAST_MONTH = MONTH_COUNT - 1;

const FUNDS: readonly FundSpec[] = [
  {
    nickname: "Global Equity",
    name: "Demo Global Equity Fund A Acc EUR",
    codeBody: "XSDEMOEQ000",
    start: 0,
    flows: { 0: 10000, 3: 12000 },
    returns: [1.8, -0.9, 2.4, 1.5, -1.2, 2.0, -0.4, -3.1, 3.6, 2.2, 0.9, 1.1, -0.8, 1.9, 2.5, -2.6, 1.4],
  },
  {
    nickname: "Euro Bonds",
    name: "Demo Euro Bond Fund I Dis EUR",
    codeBody: "XSDEMOBD000",
    start: 0,
    flows: { 0: 9000 },
    returns: [0.3, 0.2, -0.1, 0.4, 0.2, 0.1, -0.2, -0.5, 0.6, 0.3, 0.2, 0.1, 0.0, 0.3, 0.2, 0.4, 0.1],
  },
  {
    nickname: "Emerging Markets",
    name: "Demo Emerging Markets Fund A Acc USD",
    codeBody: "XSDEMOEM000",
    start: 6,
    flows: { 6: 6000 },
    returns: [-1.5, -4.2, 2.8, 3.1, -0.6, 1.8, -1.9, 2.7, 1.2, 0.8, 0.9],
  },
  {
    nickname: "Tech Growth",
    name: "Demo Global Tech Growth A Cap USD",
    codeBody: "XSDEMOTC000",
    start: 0,
    flows: { 0: 4000 },
    returns: [3.5, -2.1, 4.2, 2.6, -3.0, 3.8, -1.2, -6.5, 7.9, 4.4, 1.8, 2.9, -2.4, 3.6, 4.1, -5.2, 2.3],
  },
];

/**
 * Rounds to `digits` decimals as the nearest double to the decimal, with an exact tie going to the even digit. A tie
 * only exists when the value is a multiple of 2^-(digits+1), so it is detected exactly and never by guessing.
 */
function roundTo(value: number, digits: number): number {
  const scale = 10 ** digits;
  const isTie = Number.isInteger(value * 2 ** (digits + 1)) && !Number.isInteger(value * scale);
  if (!isTie) return Number(value.toFixed(digits));
  const lower = Math.floor(value * scale);
  return (lower % 2 === 0 ? lower : lower + 1) / scale;
}
export const round1 = (value: number): number => roundTo(value, 1);

/** The check digit that turns an invented code body into a well-formed ISIN. */
function withCheckDigit(body: string): string {
  const digits = Array.from(body)
    .map((char) => String(Number.parseInt(char, 36)))
    .join("");
  let total = 0;
  Array.from(digits)
    .reverse()
    .forEach((char, index) => {
      let digit = Number(char);
      if (index % 2 === 0) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      total += digit;
    });
  return body + String((10 - (total % 10)) % 10);
}

export interface FundSeries {
  readonly nickname: string;
  readonly name: string;
  readonly code: string;
  /** Value by month; `null` before the fund was bought. */
  readonly value: readonly (number | null)[];
  readonly invested: readonly (number | null)[];
  readonly flow: readonly number[];
}

function buildSeries(spec: FundSpec): FundSeries {
  const value: (number | null)[] = [];
  const invested: (number | null)[] = [];
  const flow: number[] = [];
  let current = 0;
  let net = 0;
  for (let month = 0; month < MONTH_COUNT; month++) {
    const paidIn = spec.flows[month] ?? 0;
    if (month < spec.start) {
      value.push(null);
      invested.push(null);
      flow.push(0);
      continue;
    }
    const monthlyReturn = spec.returns[month - spec.start - 1] ?? 0;
    current = month === spec.start ? paidIn : roundTo(current * (1 + monthlyReturn / 100) + paidIn, 2);
    net += paidIn;
    value.push(current);
    invested.push(net);
    flow.push(paidIn);
  }
  return { nickname: spec.nickname, name: spec.name, code: withCheckDigit(spec.codeBody), value, invested, flow };
}

export const FUND_SERIES: readonly FundSeries[] = FUNDS.map(buildSeries);

const monthTotal = (pick: (fund: FundSeries) => readonly (number | null)[], month: number): number =>
  FUND_SERIES.reduce((sum, fund) => sum + (pick(fund)[month] ?? 0), 0);

/** Portfolio value and net invested at every month's statement. */
export const PORTFOLIO_VALUE: readonly number[] = Array.from({ length: MONTH_COUNT }, (_, month) =>
  roundTo(
    monthTotal((fund) => fund.value, month),
    2,
  ),
);
export const PORTFOLIO_INVESTED: readonly number[] = Array.from({ length: MONTH_COUNT }, (_, month) =>
  monthTotal((fund) => fund.invested, month),
);

const valueAt = (month: number): number => PORTFOLIO_VALUE[month] ?? 0;
const investedAt = (month: number): number => PORTFOLIO_INVESTED[month] ?? 0;

/** Change in gain over each month (euros) and its return on the previous month's value (percent); none for month 0. */
export function monthGain(month: number): number {
  return roundTo(valueAt(month) - investedAt(month) - (valueAt(month - 1) - investedAt(month - 1)), 2);
}
export function monthReturn(month: number): number {
  return (100 * monthGain(month)) / valueAt(month - 1);
}

export interface FundChange {
  readonly nickname: string;
  readonly change: number;
  readonly percent: number;
}

/** Each fund's change over a month net of money paid in, the largest move first. */
export function fundChanges(month: number): FundChange[] {
  const rows: FundChange[] = [];
  for (const fund of FUND_SERIES) {
    const now = fund.value[month];
    const before = fund.value[month - 1];
    if (now === null || now === undefined || before === null || before === undefined) continue;
    const change = roundTo(now - before - (fund.flow[month] ?? 0), 2);
    rows.push({ nickname: fund.nickname, change, percent: (100 * change) / before });
  }
  return rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

/** Compounded return over the months that have one, in percent. */
export function compoundedReturn(months: readonly number[]): number {
  return 100 * (months.reduce((product, month) => product * (1 + monthReturn(month) / 100), 1) - 1);
}

/** Euros in the invented picture's own format: dots for thousands, a comma for cents, no space before the sign of euro. */
export function eur(amount: number, signed = false): string {
  const [whole = "", cents = ""] = Math.abs(amount).toFixed(2).split(".");
  const text = `${whole.replace(/\B(?=(\d{3})+$)/g, ".")},${cents}€`;
  if (signed) return (amount >= 0 ? "+" : "-") + text;
  return (amount < 0 ? "-" : "") + text;
}

export function percent(value: number, signed = true): string {
  const text = `${Math.abs(value).toFixed(2).replace(".", ",")}%`;
  return signed ? (value >= 0 ? "+" : "-") + text : text;
}
