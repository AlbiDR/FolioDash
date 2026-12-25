import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  allowed,
  apart,
  CARD,
  CHOSEN,
  contrast,
  FREE_HUES,
  fundPaint,
  LEAST_CONTRAST,
  LEAST_FROM_RESERVED,
  oklch,
  RESERVED,
  THEMES,
  type Theme,
} from "../../../scripts/lib/fund-palette.ts";
import { withFundTokens } from "../../../scripts/lib/fund-tokens.ts";
import { FUND_COLOR_SLOTS } from "../../../src/interfaces/web/features/overview/model/fund-colors.ts";

const css = readFileSync("src/interfaces/web/shared/tokens.css", "utf8");

/** A token's color in one theme; the ones read here are plain pairs of hex colors. */
function token(name: string, theme: Theme): string {
  const found = new RegExp(`${name}: (?:light-dark\\((#\\w{6}), (#\\w{6})\\)|(#\\w{6}));`, "u").exec(css);
  const color = found?.[3] ?? found?.[theme === "light" ? 1 : 2];
  if (color === undefined) throw new Error(`${name} is not a pair of hex colors.`);
  return color;
}

/** The closest pair among the first `count` funds in one theme. */
function closest(count: number, theme: Theme): { readonly normal: number; readonly blind: number } {
  const colors = Array.from({ length: count }, (_, index) => fundPaint(index + 1)[theme]);
  const pairs = colors.flatMap((one, index) => colors.slice(0, index).map((other) => apart(one, other)));
  return {
    normal: Math.min(...pairs.map(({ normal }) => normal)),
    blind: Math.min(...pairs.map(({ blind }) => blind)),
  };
}
const worst = (count: number) => {
  const [light, dark] = [closest(count, "light"), closest(count, "dark")];
  return { normal: Math.min(light.normal, dark.normal), blind: Math.min(light.blind, dark.blind) };
};
const later = Array.from({ length: FUND_COLOR_SLOTS - CHOSEN.length }, (_, index) => index + CHOSEN.length + 1);

describe("the order of the fund colors", () => {
  it("starts with the chosen eight and goes on by the rule, the same way every time", () => {
    expect(CHOSEN.map((_, index) => fundPaint(index + 1))).toEqual(CHOSEN);
    // The first the rule adds. Another value here means every fund past the eighth changes its color.
    expect([9, 10, 11, 12].map((n) => fundPaint(n))).toEqual([
      { light: "#77572f", dark: "#b49168" },
      { light: "#8a6fff", dark: "#837ac7" },
      { light: "#2b1a40", dark: "#ab6bf8" },
      { light: "#773a0e", dark: "#a25828" },
    ]);
  });

  it("does not depend on which number was asked for first", async () => {
    vi.resetModules();
    const fresh = await import("../../../scripts/lib/fund-palette.ts");
    expect(fresh.fundPaint(20)).toEqual(fundPaint(20));
    expect(fresh.fundPaint(9)).toEqual(fundPaint(9));
  });

  it("is what the token file holds", () => {
    expect(withFundTokens(css, FUND_COLOR_SLOTS)).toBe(css);
    expect(token(`--fund-${String(FUND_COLOR_SLOTS)}`, "dark")).toBe(fundPaint(FUND_COLOR_SLOTS).dark);
  });

  it("counts funds from 1", () => {
    expect(() => fundPaint(0)).toThrow("from 1");
    expect(() => fundPaint(1.5)).toThrow("from 1");
  });
});

describe.each(THEMES)("the fund colors in %s", (theme) => {
  it("never repeat up to forty", () => {
    const colors = Array.from({ length: 40 }, (_, index) => fundPaint(index + 1)[theme]);
    expect(new Set(colors).size).toBe(40);
  });

  it("stand out from every card a line is drawn on", () => {
    for (const surface of ["--sheet-top", "--color-surface", "--sheet-bottom", "--color-surface-2"])
      for (let n = 1; n <= FUND_COLOR_SLOTS; n++)
        expect(
          contrast(fundPaint(n)[theme], token(surface, theme)),
          `${String(n)} on ${surface}`,
        ).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    expect(contrast(CARD[theme], token("--color-surface", theme))).toBeLessThan(1.1);
  });

  it("stay in the hues that mean nothing else: no green, no red, no blue", () => {
    for (let n = 1; n <= FUND_COLOR_SLOTS; n++) {
      const hue = oklch(fundPaint(n)[theme])[2];
      const free = FREE_HUES.some(([from, to]) => hue >= from - 0.5 && hue <= to + 0.5);
      expect(free, `${String(n)} at ${hue.toFixed(1)} degrees`).toBe(true);
    }
    for (const n of later) expect(allowed(fundPaint(n)[theme], theme), String(n)).toBe(true);
  });

  it("keep their distance from gain, loss, the accent, checkpoints and sold funds, read from the tokens", () => {
    const meaning = ["--color-gain", "--color-loss", "--color-accent", "--series-2", "--fund-sold-strong"];
    for (const name of meaning) {
      expect(RESERVED[theme]).toContain(token(name, theme));
      for (const n of later)
        expect(apart(fundPaint(n)[theme], token(name, theme)).normal, `${String(n)}, ${name}`).toBeGreaterThanOrEqual(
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
  it("is ten with normal vision, and from the eleventh on a name is needed", () => {
    expect(worst(10).normal).toBeGreaterThan(10);
    expect(worst(11).normal).toBeLessThan(10);
  });

  it("is fewer with a color blindness: four are the clearest, and it gets closer from there", () => {
    expect(worst(4).blind).toBeGreaterThan(8.9);
    expect(worst(8).blind).toBeGreaterThan(8.5);
    expect(worst(10).blind).toBeGreaterThan(7.3);
  });

  it("never falls to the same color, even with forty", () => {
    expect(worst(15).normal).toBeGreaterThan(6.7);
    expect(worst(24).normal).toBeGreaterThan(4.8);
    expect(worst(40).normal).toBeGreaterThan(3);
    expect(worst(40).blind).toBeGreaterThan(2);
  });
});
