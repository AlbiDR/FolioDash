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
  /**
   * Good and bad stretches of the fund's own: its level at a month, against 1, joined by straight lines and held flat
   * outside them. A fund with them also swings unevenly, not as a steady wave.
   */
  readonly stretches?: readonly (readonly [month: number, level: number])[];
  /** Month the fund is bought again after it was closed, paying in what it is then worth. */
  readonly reopen?: { readonly month: number };
}

export interface DemoFlow {
  readonly month: number;
  readonly amount: number;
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
 * The default demo: ten funds over five years, added and sold at different times, one of them bought again, with
 * lump sums and part-sales of uneven sizes at uneven times, and good and bad stretches of each fund's own, so what a fund
 * did and what the money in it did are two different charts.
 */
export const TYPICAL: readonly DemoFundSpec[] = [
  {
    ...GLOBAL_EQUITY,
    name: "Global Equity",
    monthlyGrowth: 0.001,
    swing: 0.018,
    marketExposure: 1,
    stretches: [
      [0, 1],
      [8, 1.08],
      [12, 0.95],
      [12.4, 0.6],
      [19.6, 0.85],
      [20, 1.35],
      [30, 1.1],
      [36.2, 1.15],
      [36.6, 0.7],
      [43, 0.85],
      [50.2, 0.9],
      [50.6, 1.45],
      [54.8, 1.05],
      [55.2, 0.65],
      [59, 0.7],
    ],
    flows: [
      { month: 2.3, amount: 1500 },
      { month: 12.4, amount: 11000 },
      { month: 20, amount: -19000 },
      { month: 36.6, amount: 13000 },
      { month: 50.6, amount: -24000 },
      { month: 55.2, amount: 14000 },
      { month: 58.3, amount: 9000 },
    ],
  },
  {
    name: "Euro Bonds",
    code: "DEMOBD",
    startIndex: 2,
    endIndex: null,
    startValue: 8000,
    monthlyGrowth: 0.002,
    invested: 8000,
    swing: 0.006,
    marketExposure: 0.25,
    stretches: [
      [0, 1],
      [12, 0.93],
      [24, 0.96],
      [40, 1.05],
      [59, 1.08],
    ],
    flows: [
      { month: 9.4, amount: 9000 },
      { month: 14.8, amount: 4000 },
      { month: 27.3, amount: -12000 },
      { month: 33.6, amount: -4000 },
      { month: 44.9, amount: 11000 },
      { month: 56.5, amount: -7000 },
    ],
  },
  {
    name: "Tech Growth",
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
    name: "Emerging Markets",
    code: "DEMOEM",
    startIndex: 0,
    endIndex: null,
    startValue: 6600,
    monthlyGrowth: -0.003,
    invested: 6800,
    swing: 0.045,
    marketExposure: 1.2,
    stretches: [
      [0, 1],
      [7, 1.18],
      [15.2, 0.85],
      [15.6, 0.55],
      [26, 0.9],
      [33.6, 0.8],
      [34, 1.35],
      [47.2, 1.15],
      [47.6, 0.75],
      [54, 1.1],
      [59, 0.52],
    ],
    flows: [
      { month: 5.8, amount: -3500 },
      { month: 15.6, amount: 11000 },
      { month: 34, amount: -14000 },
      { month: 47.6, amount: 13000 },
      { month: 53.4, amount: 9000 },
    ],
  },
  {
    name: "Clean Energy",
    code: "DEMOCE",
    startIndex: 6,
    endIndex: 27,
    startValue: 3500,
    monthlyGrowth: 0.011,
    invested: 3300,
    swing: 0.05,
    marketExposure: 1.3,
    reopen: { month: 41 },
    stretches: [
      [6, 1],
      [14, 1.35],
      [22, 0.9],
      [27, 0.84],
      [41, 0.8],
      [50, 1.25],
      [59, 0.98],
    ],
    flows: [
      { month: 7.3, amount: 900 },
      { month: 16.9, amount: 2500 },
      { month: 18.2, amount: 300 },
      { month: 46.1, amount: 3000 },
      { month: 51.4, amount: -1500 },
    ],
  },
  {
    name: "Global Small Caps",
    code: "DEMOSC",
    startIndex: 9,
    endIndex: null,
    startValue: 4200,
    monthlyGrowth: 0.004,
    invested: 4200,
    swing: 0.035,
    marketExposure: 1.15,
    stretches: [
      [9, 1],
      [16.5, 0.85],
      [16.9, 0.55],
      [22, 1],
      [22.4, 1.45],
      [34, 1],
      [34.4, 0.65],
      [42.2, 1],
      [42.6, 1.5],
      [59, 1.05],
    ],
    flows: [
      { month: 16.9, amount: 8000 },
      { month: 22.4, amount: -9000 },
      { month: 34.4, amount: 9000 },
      { month: 42.6, amount: -10000 },
      { month: 57.1, amount: 5000 },
    ],
  },
  {
    name: "Listed Property",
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
    name: "Short-Term Bonds",
    code: "DEMOST",
    startIndex: 15,
    endIndex: null,
    startValue: 5900,
    monthlyGrowth: 0.0024,
    invested: 5900,
    swing: 0.004,
    marketExposure: 0.08,
    stretches: [
      [15, 1],
      [35, 1.02],
      [59, 1.07],
    ],
    flows: [
      { month: 22.6, amount: 1800 },
      { month: 40, amount: 2500 },
      { month: 48.3, amount: -3500 },
    ],
  },
  {
    name: "Gold",
    code: "DEMOGD",
    startIndex: 24,
    endIndex: null,
    startValue: 3000,
    monthlyGrowth: 0.005,
    invested: 3000,
    swing: 0.04,
    marketExposure: -0.25,
    stretches: [
      [24, 1],
      [31, 1.24],
      [39, 1.05],
      [47, 1.31],
      [52, 1.12],
      [59, 1.34],
    ],
    flows: [
      { month: 30.6, amount: -2000 },
      { month: 38.9, amount: 7000 },
      { month: 46.7, amount: -6000 },
      { month: 52.3, amount: 5000 },
      { month: 58.2, amount: -3500 },
    ],
  },
  {
    name: "AI and Robotics",
    code: "DEMOAI",
    startIndex: 44,
    endIndex: null,
    startValue: 4000,
    monthlyGrowth: 0.012,
    invested: 4000,
    swing: 0.04,
    marketExposure: 1.4,
    stretches: [
      [44, 1],
      [49, 1.38],
      [53, 0.95],
      [59, 1.22],
    ],
    flows: [
      { month: 46.8, amount: 1500 },
      { month: 50.5, amount: 3000 },
      { month: 56.9, amount: -2500 },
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
