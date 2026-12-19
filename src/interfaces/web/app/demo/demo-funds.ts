/**
 * The synthetic funds behind each demo portfolio. A fund's start, end and growth are counted in months, and its
 * payments in and out are spread over its life. They hold no real names, amounts or identifiers.
 */

export interface DemoFundSpec {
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
  /** Money paid in (positive) or taken out (negative) after the fund was added, recorded on the first statement from `month`. */
  readonly flows?: readonly DemoFlow[];
  /** Month the fund is bought again after it was closed, paying in what it is then worth. */
  readonly reopen?: { readonly month: number };
}

export interface DemoFlow {
  readonly month: number;
  readonly amount: number;
}

/** `amount` paid in every `every` months from `from` to `to`, so a fund grows by regular contributions. */
function regularFlows(from: number, to: number, every: number, amount: number): DemoFlow[] {
  const flows: DemoFlow[] = [];
  for (let month = from; month <= to; month += every) flows.push({ month, amount });
  return flows;
}

export const GLOBAL_EQUITY: DemoFundSpec = {
  name: "Demo Global Equity",
  code: "DEMOEQ",
  startIndex: 0,
  endIndex: null,
  startValue: 12000,
  monthlyGrowth: 0.008,
  invested: 11000,
};

/**
 * The default demo: fourteen funds over five years, added and sold at different times, one of them bought again, with
 * regular contributions, lump sums and part-sales, so the money in and out is spread across the history.
 */
export const TYPICAL: readonly DemoFundSpec[] = [
  {
    ...GLOBAL_EQUITY,
    monthlyGrowth: 0.0065,
    swing: 0.018,
    marketExposure: 1,
    flows: [...regularFlows(3, 36, 3, 500), ...regularFlows(39, 57, 3, 750), { month: 41, amount: -3000 }],
  },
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
    flows: [
      { month: 14, amount: 1500 },
      { month: 26, amount: 1500 },
      { month: 44, amount: -2000 },
    ],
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
    flows: [
      { month: 10, amount: 800 },
      { month: 31, amount: 1200 },
      { month: 52, amount: -1000 },
    ],
  },
  {
    name: "Demo Clean Energy",
    code: "DEMOCE",
    startIndex: 6,
    endIndex: 27,
    startValue: 3500,
    monthlyGrowth: 0.011,
    invested: 3300,
    swing: 0.05,
    marketExposure: 1.3,
    flows: regularFlows(8, 24, 4, 250),
    reopen: { month: 41 },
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
    flows: regularFlows(12, 30, 2, 300),
  },
  {
    name: "Demo Listed Property",
    code: "DEMOLP",
    startIndex: 12,
    endIndex: 36,
    startValue: 7000,
    monthlyGrowth: 0.003,
    invested: 7200,
    swing: 0.02,
    marketExposure: 0.8,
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
    flows: [{ month: 40, amount: 2500 }],
  },
  {
    name: "Demo Healthcare",
    code: "DEMOHC",
    startIndex: 18,
    endIndex: null,
    startValue: 4400,
    monthlyGrowth: 0.0055,
    invested: 4400,
    swing: 0.02,
    marketExposure: 0.6,
    flows: [
      { month: 24, amount: 600 },
      { month: 36, amount: 600 },
      { month: 48, amount: 600 },
    ],
  },
  {
    name: "Demo Listed Infrastructure",
    code: "DEMOIN",
    startIndex: 21,
    endIndex: 50,
    startValue: 3600,
    monthlyGrowth: 0.0045,
    invested: 3600,
    swing: 0.021,
    marketExposure: 0.65,
  },
  {
    name: "Demo Gold",
    code: "DEMOGD",
    startIndex: 24,
    endIndex: null,
    startValue: 3000,
    monthlyGrowth: 0.005,
    invested: 3000,
    swing: 0.04,
    marketExposure: -0.25,
    flows: [{ month: 45, amount: 1000 }],
  },
  {
    name: "Demo Japan Equity",
    code: "DEMOJP",
    startIndex: 27,
    endIndex: null,
    startValue: 5200,
    monthlyGrowth: 0.0035,
    invested: 5200,
    swing: 0.03,
    marketExposure: 0.9,
    flows: regularFlows(30, 54, 6, 400),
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
    flows: regularFlows(36, 57, 3, 400),
  },
  {
    name: "Demo AI and Robotics",
    code: "DEMOAI",
    startIndex: 44,
    endIndex: null,
    startValue: 4000,
    monthlyGrowth: 0.012,
    invested: 4000,
    swing: 0.04,
    marketExposure: 1.4,
    flows: [
      { month: 50, amount: 500 },
      { month: 54, amount: 500 },
    ],
  },
];

export const LONG: readonly DemoFundSpec[] = [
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
export const FREQUENT: readonly DemoFundSpec[] = [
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

export const DIFFERENT: readonly DemoFundSpec[] = [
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

export const MANY: readonly DemoFundSpec[] = Array.from({ length: 12 }, (_, index) => ({
  name: `Demo Fund ${String.fromCharCode(65 + index)}`,
  code: `DEMOF${String.fromCharCode(65 + index)}`,
  startIndex: index % 4,
  endIndex: index % 5 === 4 ? 5 : null,
  startValue: 3000 + index * 1500,
  monthlyGrowth: (index % 3) * 0.004 - 0.002,
  invested: 3000 + index * 1400,
}));
