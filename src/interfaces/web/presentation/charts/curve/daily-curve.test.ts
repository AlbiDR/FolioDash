import { describe, expect, it } from "vitest";
import { estimatedGaps } from "../estimate/estimated-gap";
import { filledValue } from "../estimate/estimated-gap-layer";
import type { ChartSeries } from "../line-chart-geometry";
import type { ChartView } from "../motion/geometry-morph";
import { curveStrength, drawCurve, drawInvested, placedIn } from "./curve-drawing";
import { curveExtent, dailyCurve, type DailyCurve, mixedCurve, roundedCurve, steppedCurve } from "./daily-curve";

const DAY = 86_400_000;
const at = (day: number): number => day * DAY;

// 1,000 on day 0. 1,500 on day 10, with 400 added that day (FD-033). Bought again on day 20, and 1,200 on day 30.
const recorded = [
  { time: at(0), valueCents: 100_000, netInvestedCents: 100_000 },
  { time: at(10), valueCents: 150_000, netInvestedCents: 140_000 },
  { time: at(20), valueCents: 90_000, netInvestedCents: 90_000, breakBefore: true },
  { time: at(30), valueCents: 120_000, netInvestedCents: 90_000 },
];
const observations: readonly ChartSeries[] = [
  {
    id: "value",
    label: "Value",
    points: recorded.map(({ time, valueCents, breakBefore }) => ({
      time,
      value: valueCents / 100,
      breakBefore: breakBefore === true,
    })),
  },
  {
    id: "invested",
    label: "Net invested",
    dashed: true,
    points: recorded.map(({ time, netInvestedCents }) => ({ time, value: netInvestedCents / 100 })),
  },
];
const paths = estimatedGaps(recorded);

function made(priced = false): DailyCurve {
  const known = paths.map((path) =>
    path.start === 0 ? { ...path, known: [{ time: at(4), cents: 104_000, priced: 1, held: 2 }] } : path,
  );
  const curve = dailyCurve(priced ? known : paths, observations);
  if (curve === null) throw new Error("The sample has a curve.");
  return curve;
}

const plot = { left: 10, top: 20, width: 300, height: 100 };
const view = (from: number, to: number): ChartView => ({ time: [at(from), at(to)], value: [500, 1500], plot });
/** Every place a path goes to, whatever the command. */
const ends = (path: string): readonly (readonly [number, number])[] =>
  [...path.matchAll(/([ML])([-\d.]+),([-\d.]+)|C[^ ]+ [^ ]+ ([-\d.]+),([-\d.]+)/gu)].map((found) => [
    Number(found[2] ?? found[4]),
    Number(found[3] ?? found[5]),
  ]);

describe("one curve for a whole history", () => {
  it("has the recorded value on every statement and the filled line's reading between them", () => {
    const curve = made();
    for (const { time, valueCents } of recorded) expect(curve.value[time / DAY]).toBe(valueCents / 100);
    for (const day of [3, 5, 9, 24]) expect(curve.value[day]).toBe(filledValue(paths, observations, at(day)));
  });

  it("knows the value before money moved, and changes net invested on that day alone", () => {
    const curve = made();
    expect(curve.before[10]).toBe(1100);
    expect(curve.before[5]).toBe(curve.value[5]);
    expect([curve.invested[9], curve.invested[10], curve.invested[19]]).toEqual([1000, 1400, 1400]);
  });

  it("has no value where nothing joins two statements", () => {
    const { value } = made();
    expect([value[11], value[15], value[19]].every(Number.isNaN)).toBe(true);
  });

  it("fits the axis to the days a period shows and to nothing outside it", () => {
    const curve = made();
    expect(curveExtent(curve, at(20), at(30), "value")).toEqual([900, 1200]);
    expect(curveExtent(curve, at(0), at(10), "invested")).toEqual([1000, 1400]);
    expect(curveExtent(curve, at(0), at(10), "value")?.[1]).toBe(1500);
    expect(curveExtent(curve, at(12), at(18), "value")).toBeNull();
  });
});

describe("a line rounded through its points", () => {
  it("passes every point with no step where money moved, and stays apart where it starts anew", () => {
    const curve = made();
    const rounded = roundedCurve(curve, [at(0), at(10), at(20), at(30)]);
    for (const day of [0, 10, 20, 30]) expect(rounded.value[day]).toBe(curve.value[day]);
    expect(rounded.before).toBe(rounded.value);
    // 1,000 to 1,500 all the way, where the line with its step reads 1,100 on the day before.
    expect(rounded.value[5]).toBeCloseTo(1250, 0);
    expect(rounded.value[9]).toBeGreaterThan(1300);
    expect(Number.isNaN(rounded.value[15])).toBe(true);
    expect(rounded.invested).toBe(curve.invested);
  });
});

describe("a line on its way from one step to another", () => {
  const straight = (value: number, days = 5): DailyCurve => {
    const line = Float64Array.from({ length: days }, () => value);
    return { first: 0, value: line, before: line, starts: new Set(), factual: null, tones: null, invested: line };
  };

  it("has gone the same share of the way on every day, and is the new line at the end", () => {
    const [from, to] = [straight(100), straight(200)];
    expect([...mixedCurve(from, to, 0.25).value]).toEqual([125, 125, 125, 125, 125]);
    expect([...mixedCurve(from, to, 0.25).invested]).toEqual([125, 125, 125, 125, 125]);
    expect(mixedCurve(from, to, 1)).toBe(to);
  });

  it("is the new line at once where the two are not of the same history, and on a day the old one had nothing", () => {
    expect(mixedCurve(straight(100, 4), straight(200), 0.5).value[0]).toBe(200);
    const broken = { ...straight(100), value: Float64Array.from([100, NaN, 100, 100, 100]) };
    expect([...mixedCurve(broken, straight(200), 0.5).value]).toEqual([150, 200, 150, 150, 150]);
  });
});

describe("a curve drawn in a view", () => {
  it("goes through every statement in view, wide or narrow", () => {
    for (const width of [300, 40]) {
      const shown = { ...view(0, 30), plot: { ...plot, width } };
      const { x, y } = placedIn(shown);
      const places = ends(drawCurve(made(), shown).line);
      for (const { time, valueCents } of recorded)
        expect(
          places.some(([px, py]) => Math.abs(px - x(time)) < 0.02 && Math.abs(py - y(valueCents / 100)) < 0.02),
          `${String(width)} wide, day ${String(time / DAY)}`,
        ).toBe(true);
    }
  });

  it("keeps the highest and the lowest day where many days share a place", () => {
    const days = Float64Array.from({ length: 2000 }, (_, day) => (day === 777 ? 1450 : day === 1234 ? 550 : 1000));
    const curve: DailyCurve = {
      first: 0,
      value: days,
      before: days,
      starts: new Set(),
      factual: null,
      tones: null,
      invested: days,
    };
    const shown = view(0, 1999);
    const heights = ends(drawCurve(curve, shown).line).map(([, y]) => y);
    expect(Math.min(...heights)).toBeCloseTo(placedIn(shown).y(1450), 1);
    expect(Math.max(...heights)).toBeCloseTo(placedIn(shown).y(550), 1);
    expect(heights.length).toBeLessThan(plot.width * 2);
  });

  it("breaks where the fund was bought again, with an area of its own under each part", () => {
    for (const width of [300, 40]) {
      const { line, areas } = drawCurve(made(), { ...view(0, 30), plot: { ...plot, width } });
      expect(line.match(/M/gu)).toHaveLength(2);
      expect(areas).toHaveLength(2);
    }
  });

  it("begins and ends at the sides of the plot, on the line itself, wherever between two days they fall", () => {
    const whole = view(0, 10);
    for (const width of [300, 6]) {
      const shown = { ...view(2.4, 7.7), plot: { ...plot, width } };
      const { line, shape } = drawCurve(made(), shown);
      const places = ends(line);
      expect(places[0]?.[0]).toBe(plot.left);
      expect(places.at(-1)?.[0]).toBe(plot.left + width);
      expect([shape[0]?.start, shape.at(-1)?.end]).toEqual([plot.left, plot.left + width]);
    }
    // The cut line is as high at the edge as the whole one is there.
    const at24 = drawCurve(made(), whole).shape.find(({ start, end }) => start <= 82 && end >= 82);
    const [a = 0, b = 0, c = 0, d = 0] = at24?.y ?? [];
    const share = (82 - (at24?.start ?? 0)) / ((at24?.end ?? 1) - (at24?.start ?? 0));
    const rest = 1 - share;
    const height = rest ** 3 * a + 3 * rest ** 2 * share * b + 3 * rest * share ** 2 * c + share ** 3 * d;
    expect(ends(drawCurve(made(), view(2.4, 7.7)).line)[0]?.[1]).toBeCloseTo(height, 1);
    expect(drawInvested(made(), view(2.4, 10))).toMatch(/^M10\.00,/u);
  });

  it("steps net invested on the day money moved", () => {
    const { x, y } = placedIn(view(0, 10));
    expect(drawInvested(made(), view(0, 10))).toBe(
      `M${x(0).toFixed(2)},${y(1000).toFixed(2)}H${x(at(10)).toFixed(2)}V${y(1400).toFixed(2)}H${x(at(10)).toFixed(2)}`,
    );
  });

  it("has one tone for each stretch between two points of a week or month, by how much of it is known", () => {
    const daily = made(true);
    // Two stretches of ten days, of which a half and all are known.
    const known = (from: number, days: number) =>
      Array.from({ length: days }, (_, day) => ({ time: at(from + 1 + day), cents: 0, priced: 1, held: 1 }));
    const stretch = (from: number, days: number) => ({
      ...(paths[0] as (typeof paths)[number]),
      ...{
        start: at(from),
        middle: at(from + 5),
        end: at(from + 10),
        stepped: true as const,
        known: known(from, days),
      },
    });
    const points = [0, 10, 20].map((day) => ({ time: at(day), value: 1000 }));
    const series: readonly ChartSeries[] = [{ id: "value", label: "Value", points }];
    const curve = steppedCurve([stretch(0, 4), stretch(10, 9)], series, daily);
    const strength = curveStrength(curve, view(0, 20)) ?? [];
    for (const stop of [0, 20, 60]) expect(strength[stop], String(stop)).toBeCloseTo(0.7, 5);
    for (const stop of [100, 140, 160]) expect(strength[stop], String(stop)).toBeCloseTo(1, 5);
    // On its way from the daily line it has gone the same share of the way in tone.
    const [from, to] = [curveStrength(daily, view(0, 10)) ?? [], curveStrength(curve, view(0, 10)) ?? []];
    const half = curveStrength({ ...curve, change: { from: daily, share: 0.5 } }, view(0, 10)) ?? [];
    expect(half[32]).toBeCloseTo(((from[32] ?? 0) + (to[32] ?? 0)) / 2, 5);
  });

  it("is as strong everywhere without prices, and quieter between known days with them", () => {
    expect(curveStrength(made(), view(0, 10))).toBeNull();
    const strength = curveStrength(made(true), view(0, 10)) ?? [];
    expect(strength[0]).toBeCloseTo(1, 3);
    expect(strength[64]).toBeCloseTo(0.7, 2);
    expect(strength[32]).toBeCloseTo(0.4, 5);
  });
});
