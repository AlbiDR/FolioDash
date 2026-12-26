import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  allowed,
  apart,
  arranged,
  CARD,
  CHOSEN,
  continued,
  contrast,
  distance,
  FREE_HUES,
  type FundPaint,
  fundSet,
  improved,
  LEAST_CONTRAST,
  LEAST_FROM_RESERVED,
  oklch,
  RESERVED,
  smallest,
  smallestStep,
  THEMES,
  type Theme,
} from "../../../scripts/lib/fund-palette.ts";
import { withFundTokens } from "../../../scripts/lib/fund-tokens.ts";
import { FUND_COLOR_SETS, FUND_COLOR_SLOTS } from "../../../src/interfaces/web/features/overview/model/fund-colors.ts";

const css = readFileSync("src/interfaces/web/shared/tokens.css", "utf8");

/** A token's color in one theme; the ones read here are plain pairs of hex colors. */
function token(name: string, theme: Theme): string {
  const found = new RegExp(`${name}: (?:light-dark\\((#\\w{6}), (#\\w{6})\\)|(#\\w{6}));`, "u").exec(css);
  const color = found?.[3] ?? found?.[theme === "light" ? 1 : 2];
  if (color === undefined) throw new Error(`${name} is not a pair of hex colors.`);
  return color;
}

/** The set for `count` funds as the token file holds it. */
const setOf = (count: number): readonly FundPaint[] =>
  Array.from({ length: count === FUND_COLOR_SETS ? FUND_COLOR_SLOTS : count }, (_, index) => ({
    light: token(`--fund-${String(count)}-${String(index + 1)}`, "light"),
    dark: token(`--fund-${String(count)}-${String(index + 1)}`, "dark"),
  }));
const everySet = Array.from({ length: FUND_COLOR_SETS }, (_, index) => setOf(index + 1));
/** The sets by their number of funds, without the colors the last one goes on with. */
const sets = everySet.map((paints, index) => paints.slice(0, index + 1));
const set = (count: number): readonly FundPaint[] => sets[count - 1] ?? [];
/** One text for a set in any order. */
const colorsOf = (paints: readonly FundPaint[]): readonly string[] =>
  paints.map(({ light, dark }) => `${light} ${dark}`).sort();

/** The closest pair of a set in the theme that shows it closest. */
function closest(paints: readonly FundPaint[]): { readonly normal: number; readonly blind: number } {
  const pairs = paints.flatMap((one, index) =>
    paints.slice(0, index).flatMap((other) => THEMES.map((theme) => apart(one[theme], other[theme]))),
  );
  return {
    normal: Math.min(...pairs.map(({ normal }) => normal)),
    blind: Math.min(...pairs.map(({ blind }) => blind)),
  };
}

/** The smallest distance among the first N colors of the one fixed order these sets replaced, for N from 2 to 24. */
const FIXED_ORDER = [
  12.55, 12.55, 12.55, 12.55, 12.01, 12.01, 11.96, 10.3, 10.27, 8.71, 7.4, 7.34, 6.77, 6.46, 6.15, 5.94, 5.63, 5.35,
  5.2, 4.99, 4.82, 4.79, 4.59,
] as const;

describe("the set for each number of funds", () => {
  it("is the owner's eight for eight funds, and the first of them for one", () => {
    expect(colorsOf(set(8))).toEqual(colorsOf(CHOSEN));
    expect(set(1)).toEqual(CHOSEN.slice(0, 1));
  });

  it("is what the search finds, the same way every time", () => {
    for (const count of [4, 8, 9]) expect(fundSet(count), String(count)).toEqual(set(count));
  }, 30_000);

  it("cannot be made better by exchanging any one color, and has the order the rule gives it", () => {
    for (const [index, paints] of sets.entries()) {
      if (index + 1 === 1 || index + 1 === CHOSEN.length) continue;
      expect(improved(paints), String(index + 1)).toEqual(paints);
    }
    expect(smallestStep(arranged(set(12)))).toBeCloseTo(smallestStep(set(12)));
  }, 30_000);

  it("keeps its closest pair at least as far apart as the fixed order did", () => {
    for (const [index, before] of FIXED_ORDER.entries())
      expect(smallest(set(index + 2)), String(index + 2)).toBeGreaterThanOrEqual(before);
  });

  it("puts clearly different colors side by side", () => {
    for (const paints of sets.slice(1)) {
      expect(smallestStep(paints), String(paints.length)).toBeGreaterThan(15);
      if (paints.length >= 8) expect(smallestStep(paints)).toBeGreaterThan(1.5 * smallest(paints));
    }
    const [one, other] = CHOSEN;
    if (one === undefined || other === undefined) throw new Error("There are eight.");
    expect(distance(one, one)).toBe(0);
    expect(distance(one, other)).toBe(distance(other, one));
  });

  it("goes on past the last set, each color the farthest from all before it", () => {
    expect(continued(set(FUND_COLOR_SETS), FUND_COLOR_SLOTS)).toEqual(everySet.at(-1));
  });

  it("is written between the marks of the token file and nowhere else", () => {
    expect(withFundTokens(css, everySet)).toBe(css);
    expect(() => withFundTokens("", everySet)).toThrow("marks");
  });

  it("counts funds from 1", () => {
    expect(() => fundSet(0)).toThrow("from 1");
    expect(() => fundSet(1.5)).toThrow("from 1");
  });
});

describe.each(THEMES)("the fund colors in %s", (theme) => {
  const all = everySet.map((paints) => paints.map((paint) => paint[theme]));
  const chosen = new Set(CHOSEN.map((paint) => paint[theme]));
  const every = [...new Set(all.flat())];
  const searched = every.filter((color) => !chosen.has(color));

  it("never repeat within a set", () => {
    for (const colors of all) expect(new Set(colors).size).toBe(colors.length);
  });

  it("stand out from every card a line is drawn on", () => {
    for (const surface of ["--sheet-top", "--color-surface", "--sheet-bottom", "--color-surface-2"])
      for (const color of every)
        expect(contrast(color, token(surface, theme)), `${color} on ${surface}`).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    expect(contrast(CARD[theme], token("--color-surface", theme))).toBeLessThan(1.1);
  });

  it("stay in the hues that mean nothing else: no green, no red, no blue", () => {
    for (const color of every) {
      const hue = oklch(color)[2];
      const free = FREE_HUES.some(([from, to]) => hue >= from - 0.5 && hue <= to + 0.5);
      expect(free, `${color} at ${hue.toFixed(1)} degrees`).toBe(true);
    }
    for (const color of searched) expect(allowed(color, theme), color).toBe(true);
  });

  it("keep their distance from gain, loss, the accent, checkpoints and sold funds, read from the tokens", () => {
    const meaning = ["--color-gain", "--color-loss", "--color-accent", "--series-2", "--fund-sold-strong"];
    for (const name of meaning) {
      expect(RESERVED[theme]).toContain(token(name, theme));
      for (const color of searched)
        expect(apart(color, token(name, theme)).normal, `${color}, ${name}`).toBeGreaterThanOrEqual(
          LEAST_FROM_RESERVED,
        );
    }
    // The chosen eight, as measured: only gold comes nearer than that to one of them, the mark of a checkpoint.
    for (const [index, paint] of CHOSEN.entries())
      for (const name of meaning)
        expect(apart(paint[theme], token(name, theme)).normal).toBeGreaterThan(
          index === 2 && name === "--series-2" ? 6.8 : 11.9,
        );
  });
});

describe("how many funds color alone tells apart", () => {
  // OKLab distances times 100: about 2 is just visible side by side, 10 is safe for thin lines that cross.
  it("is eleven with normal vision, and from the twelfth on a name is needed", () => {
    for (const paints of sets.slice(1, 11)) expect(closest(paints).normal, String(paints.length)).toBeGreaterThan(10);
    for (const paints of sets.slice(11)) expect(closest(paints).normal, String(paints.length)).toBeLessThan(10);
  });

  it("is seven with a color blindness", () => {
    for (const paints of sets.slice(1, 7)) expect(closest(paints).blind, String(paints.length)).toBeGreaterThan(10);
    for (const paints of sets.slice(7)) expect(closest(paints).blind, String(paints.length)).toBeLessThan(10);
  });

  it("never falls to the same color, even with forty", () => {
    expect(closest(set(15)).normal).toBeGreaterThan(8);
    expect(closest(set(24)).normal).toBeGreaterThan(5.8);
    expect(closest(everySet.at(-1) ?? []).normal).toBeGreaterThan(3);
    expect(closest(everySet.at(-1) ?? []).blind).toBeGreaterThan(2);
  });
});
