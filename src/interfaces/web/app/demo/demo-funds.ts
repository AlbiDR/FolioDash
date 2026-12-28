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
   * A fund that wobbles unevenly, not as a steady wave, and whose price depends on the date alone, so that how its line
   * and the holding's differ comes from the money moved.
   */
  readonly uneven?: true;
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
 * spells of buying and of selling at uneven times and sizes while the prices stay ordinary, so what a fund did and what
 * the money in it did are two different charts.
 */
export const TYPICAL: readonly DemoFundSpec[] = [
  {
    ...GLOBAL_EQUITY,
    name: "Global Equity",
    monthlyGrowth: 0.007,
    swing: 0.018,
    marketExposure: 0.6,
    uneven: true,
    flows: [
      { month: 2.3, amount: 3080 },
      { month: 4.1, amount: 4740 },
      { month: 5.6, amount: 4140 },
      { month: 16.4, amount: -3470 },
      { month: 18.2, amount: -3760 },
      { month: 21.3, amount: -2970 },
      { month: 23.1, amount: -3270 },
      { month: 26.4, amount: -2140 },
      { month: 29.2, amount: -2190 },
      { month: 32.5, amount: -1370 },
      { month: 43.3, amount: 3130 },
      { month: 45.1, amount: 3600 },
      { month: 48.4, amount: 3900 },
      { month: 55.2, amount: 3190 },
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
    marketExposure: 0.1,
    uneven: true,
    flows: [
      { month: 22.5, amount: -650 },
      { month: 9.4, amount: 1120 },
      { month: 17.2, amount: 750 },
      { month: 29.6, amount: 1850 },
      { month: 41.1, amount: 1140 },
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
    flows: [
      { month: 1.6, amount: 900 },
      { month: 3, amount: -1200 },
    ],
  },
  {
    name: "Emerging Markets",
    code: "DEMOEM",
    startIndex: 0,
    endIndex: null,
    startValue: 6600,
    monthlyGrowth: -0.004,
    invested: 6800,
    swing: 0.035,
    marketExposure: 0.7,
    uneven: true,
    flows: [
      { month: 4.6, amount: -1670 },
      { month: 9.3, amount: 1280 },
      { month: 12.2, amount: 1780 },
      { month: 15.1, amount: 1920 },
      { month: 19.4, amount: 1940 },
      { month: 24.3, amount: 2130 },
      { month: 28.2, amount: 3650 },
      { month: 33.1, amount: 3490 },
      { month: 37.4, amount: 3730 },
      { month: 46.2, amount: 5360 },
      { month: 49.3, amount: 5650 },
      { month: 55.1, amount: 3440 },
    ],
  },
  {
    name: "Clean Energy",
    code: "DEMOCE",
    startIndex: 6,
    endIndex: 27,
    startValue: 3500,
    monthlyGrowth: 0.001,
    invested: 3300,
    swing: 0.04,
    marketExposure: 0.7,
    reopen: { month: 41 },
    uneven: true,
    flows: [
      { month: 8.5, amount: 1000 },
      { month: 13.2, amount: 970 },
      { month: 18.4, amount: -1740 },
      { month: 21.3, amount: -1200 },
      { month: 24.2, amount: -560 },
      { month: 43.4, amount: 920 },
      { month: 46.2, amount: 1070 },
      { month: 50.3, amount: 1220 },
      { month: 55.4, amount: 1450 },
    ],
  },
  {
    name: "Global Small Caps",
    code: "DEMOSC",
    startIndex: 9,
    endIndex: null,
    startValue: 4200,
    monthlyGrowth: 0.006,
    invested: 4200,
    swing: 0.028,
    marketExposure: 0.65,
    uneven: true,
    flows: [
      { month: 13.2, amount: 1600 },
      { month: 17.4, amount: 2910 },
      { month: 22.1, amount: 3460 },
      { month: 26.3, amount: 2670 },
      { month: 36.3, amount: -2390 },
      { month: 39.2, amount: -2650 },
      { month: 42.4, amount: -2020 },
      { month: 45.6, amount: -1930 },
      { month: 49.3, amount: -1470 },
      { month: 53.2, amount: -1200 },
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
    flows: [
      { month: 16.3, amount: 1100 },
      { month: 28.6, amount: -2760 },
    ],
  },
  {
    name: "Short-Term Bonds",
    code: "DEMOST",
    startIndex: 15,
    endIndex: null,
    startValue: 5900,
    monthlyGrowth: 0.0022,
    invested: 5900,
    swing: 0.004,
    marketExposure: 0.08,
    uneven: true,
    flows: [
      { month: 19.3, amount: 2410 },
      { month: 22.2, amount: 3840 },
      { month: 26.4, amount: 3710 },
      { month: 40.2, amount: -5020 },
      { month: 43.5, amount: -4110 },
      { month: 47.1, amount: -2300 },
    ],
  },
  {
    name: "Gold",
    code: "DEMOGD",
    startIndex: 24,
    endIndex: null,
    startValue: 3000,
    monthlyGrowth: 0.006,
    invested: 3000,
    swing: 0.03,
    marketExposure: -0.25,
    uneven: true,
    flows: [
      { month: 28.3, amount: 950 },
      { month: 31.2, amount: 1490 },
      { month: 34.4, amount: 1410 },
      { month: 45.3, amount: -2250 },
      { month: 49.2, amount: -1940 },
      { month: 54.4, amount: -730 },
    ],
  },
  {
    name: "AI and Robotics",
    code: "DEMOAI",
    startIndex: 44,
    endIndex: null,
    startValue: 4000,
    monthlyGrowth: 0.01,
    invested: 4000,
    swing: 0.035,
    marketExposure: 0.8,
    uneven: true,
    flows: [
      { month: 54.6, amount: -700 },
      { month: 45.4, amount: 580 },
      { month: 47.2, amount: 880 },
      { month: 49.3, amount: 1400 },
      { month: 51.2, amount: 1820 },
      { month: 53.4, amount: 1890 },
      { month: 55.3, amount: 2260 },
      { month: 57.2, amount: 2180 },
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
    flows: [
      { month: 7, amount: 2500 },
      { month: 19, amount: -1800 },
    ],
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
    flows: [
      { month: 11, amount: -1200 },
      { month: 23, amount: -900 },
    ],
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
    flows: [
      { month: 18, amount: 700 },
      { month: 25, amount: -1100 },
    ],
  },
];

/** Three funds held throughout, recorded every week: the one demo where a month holds several statements. */
export const FREQUENT: readonly DemoFundSpec[] = [
  {
    ...GLOBAL_EQUITY,
    monthlyGrowth: 0.006,
    swing: 0.012,
    marketExposure: 1,
    flows: [
      { month: 4.3, amount: 2200 },
      { month: 11.2, amount: 1600 },
    ],
  },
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
    flows: [
      { month: 3, amount: -900 },
      { month: 9.5, amount: -1400 },
    ],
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
    flows: [
      { month: 5.5, amount: 1300 },
      { month: 12, amount: 800 },
    ],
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
    flows: [
      { month: 2, amount: -4000 },
      { month: 6, amount: 2500 },
    ],
  },
  {
    name: "Example Emerging Markets",
    code: "EXEMK",
    startIndex: 0,
    endIndex: 3,
    startValue: 9000,
    monthlyGrowth: -0.006,
    invested: 9500,
    flows: [
      { month: 1, amount: 1500 },
      { month: 2, amount: -2500 },
    ],
  },
  {
    name: "Example Short Duration",
    code: "EXSHD",
    startIndex: 4,
    endIndex: null,
    startValue: 15000,
    monthlyGrowth: 0.002,
    invested: 15000,
    flows: [
      { month: 5, amount: 3000 },
      { month: 7, amount: -1800 },
    ],
  },
  {
    name: "Example Climate Fund",
    code: "EXCLM",
    startIndex: 5,
    endIndex: null,
    startValue: 6000,
    monthlyGrowth: 0.011,
    invested: 5800,
    flows: [
      { month: 6, amount: -1100 },
      { month: 7, amount: 800 },
    ],
  },
];

/** One purchase and one sale each, of different sizes and months, so no fund's line is only its price. */
function twoMoves(index: number): DemoFlow[] {
  const start = index % 4;
  const bought = { month: start + 1 + (index % 2), amount: 400 + index * 170 };
  const sold = { month: start + 3, amount: -(300 + ((index * 5) % 12) * 90) };
  return index % 3 === 0
    ? [bought, sold]
    : [
        { ...bought, month: sold.month },
        { ...sold, month: bought.month },
      ];
}

export const MANY: readonly DemoFundSpec[] = Array.from({ length: 12 }, (_, index) => ({
  name: `Demo Fund ${String.fromCharCode(65 + index)}`,
  code: `DEMOF${String.fromCharCode(65 + index)}`,
  startIndex: index % 4,
  endIndex: index % 5 === 4 ? 5 : null,
  startValue: 3000 + index * 1500,
  monthlyGrowth: (index % 3) * 0.004 - 0.002,
  invested: 3000 + index * 1400,
  flows: twoMoves(index),
}));
