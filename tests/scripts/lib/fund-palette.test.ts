import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apart, contrast, likeness } from "../../../scripts/lib/color-vision.ts";
import {
  balanced,
  LOOK,
  mostPurple,
  isPurple,
  readAsGainAndLoss,
  type Theme,
} from "../../../scripts/lib/fund-families.ts";
import {
  allowed,
  arranged,
  CARD,
  CHOSEN,
  continued,
  familyOf,
  type FundPaint,
  fundSet,
  improved,
  keptOf,
  LEAST_CONTRAST,
  LEAST_FROM_SOLD,
  MEANING,
  smallest,
  smallestStep,
  SOLD,
  THEMES,
} from "../../../scripts/lib/fund-palette.ts";
import { fundTable } from "../../../scripts/lib/fund-table.ts";
import { FUND_COLOR_SETS, FUND_COLOR_SLOTS } from "../../../src/interfaces/web/features/overview/model/fund-colors.ts";
import { FUND_SETS as TABLE } from "../../../src/interfaces/web/presentation/fund-sets.ts";

const css = readFileSync("src/interfaces/web/shared/tokens.css", "utf8");

/** A token's color in one theme; the ones read here are plain pairs of hex colors. */
function token(name: string, theme: Theme): string {
  const found = new RegExp(`${name}: (?:light-dark\\((#\\w{6}), (#\\w{6})\\)|(#\\w{6}));`, "u").exec(css);
  const color = found?.[3] ?? found?.[theme === "light" ? 1 : 2];
  if (color === undefined) throw new Error(`${name} is not a pair of hex colors.`);
  return color;
}

/** Every set as the app holds it. */
const everySet: readonly (readonly FundPaint[])[] = TABLE.map((row) =>
  (row.match(/.{12}/gu) ?? []).map((pair) => ({ light: `#${pair.slice(0, 6)}`, dark: `#${pair.slice(6)}` })),
);
/** The sets by their number of funds, without the colors the last one goes on with. */
const sets = everySet.map((paints, index) => paints.slice(0, index + 1));
const set = (count: number): readonly FundPaint[] => sets[count - 1] ?? [];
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

const familiesIn = (paints: readonly FundPaint[]): readonly string[] => paints.map((paint) => familyOf(paint));

describe("the set for each number of funds", () => {
  it("keeps those of the owner's eight that fit the look, and gives one fund the first color of three", () => {
    for (const paint of keptOf(CHOSEN.length)) expect(set(8)).toContainEqual(paint);
    expect(set(1)).toEqual(set(3).slice(0, 1));
  });

  it("is what the search finds, the same way every time", () => {
    for (const count of [4, 8]) expect(fundSet(count), String(count)).toEqual(set(count));
  }, 60_000);

  it("cannot be made better by exchanging any one color, and has the order the rule gives it", () => {
    for (const paints of sets.slice(1))
      if (paints.length !== CHOSEN.length) expect(improved(paints), String(paints.length)).toEqual(paints);
    expect(smallestStep(arranged(set(12)))).toBeCloseTo(smallestStep(set(12)));
  }, 60_000);

  it("is varied: every color from another family while there are any, and few pinks and purples", () => {
    for (const paints of sets) {
      const names = familiesIn(paints);
      expect(balanced(names, LOOK), names.join(" ")).toBe(true);
      expect(new Set(names).size, names.join(" ")).toBe(Math.min(paints.length, 11));
      expect(names.filter(isPurple).length).toBeLessThanOrEqual(mostPurple(paints.length));
    }
    expect([3, 4, 8, 12, 24].map(mostPurple)).toEqual([1, 1, 2, 3, 6]);
  });

  it("puts clearly different colors of different families side by side, and never a green beside a red", () => {
    for (const paints of sets.slice(1)) {
      const names = familiesIn(paints);
      expect(smallestStep(paints), String(paints.length)).toBeGreaterThan(9);
      for (const [index, name] of names.slice(1).entries()) {
        expect(name).not.toBe(names[index]);
        expect(readAsGainAndLoss(name, names[index] ?? "")).toBe(false);
      }
      const both = names.includes("green") && names.some((name) => readAsGainAndLoss("green", name));
      if (paints.length <= 10) expect(both, names.join(" ")).toBe(false);
    }
  });

  it("goes on past the last set, each color the farthest from all before it", () => {
    expect(continued(set(FUND_COLOR_SETS), FUND_COLOR_SLOTS)).toEqual(everySet.at(-1));
  });

  it("is what the app's file holds, and nothing else is in it", () => {
    expect(everySet).toHaveLength(FUND_COLOR_SETS);
    expect(fundTable(everySet)).toBe(readFileSync("src/interfaces/web/presentation/fund-sets.ts", "utf8"));
  });

  it("counts funds from 1", () => {
    expect(() => fundSet(0)).toThrow("from 1");
    expect(() => fundSet(1.5)).toThrow("from 1");
  });
});

describe.each(THEMES)("the fund colors in %s", (theme) => {
  const all = everySet.map((paints) => paints.map((paint) => paint[theme]));
  const every = [...new Set(all.flat())];

  it("never repeat within a set", () => {
    for (const colors of all) expect(new Set(colors).size).toBe(colors.length);
  });

  it("stand out from every card a line is drawn on", () => {
    for (const surface of ["--sheet-top", "--color-surface", "--sheet-bottom", "--color-surface-2"])
      for (const color of every)
        expect(contrast(color, token(surface, theme)), `${color} on ${surface}`).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    expect(contrast(CARD[theme], token("--color-surface", theme))).toBeLessThan(1.1);
  });

  it("never look like a gain, a loss or the accent, read from the tokens", () => {
    for (const { name, hex, least } of MEANING[theme]) {
      expect(token(name, theme)).toBe(hex);
      for (const color of every) expect(likeness(color, hex), `${color}, ${name}`).toBeGreaterThanOrEqual(least);
    }
    for (const color of every) expect(allowed(color, theme), color).toBe(true);
  });

  it("are not the gray of a sold fund", () => {
    expect(SOLD[theme]).toEqual([token("--fund-sold-strong", theme), token("--fund-sold-soft", theme)]);
    for (const color of every)
      for (const gray of SOLD[theme]) expect(apart(color, gray).normal, color).toBeGreaterThanOrEqual(LEAST_FROM_SOLD);
  });
});

describe("what looks like a gain or a loss", () => {
  it("is a likeness of the color with its lighter and darker shades, not a whole hue", () => {
    // A darker loss is still a loss, though its plain distance is large.
    expect(likeness("#8a1029", "#b8213f")).toBeLessThan(10);
    expect(allowed("#8a1029", "light")).toBe(false);
    expect(allowed("#1a8058", "light")).toBe(false);
    expect(allowed("#5fdca6", "dark")).toBe(false);
    expect(allowed("#ff9aa8", "dark")).toBe(false);
    // Olive and terracotta are not.
    expect(allowed("#808800", "light")).toBe(true);
    expect(allowed("#96532f", "light")).toBe(true);
  });
});

describe("how many funds color alone tells apart", () => {
  // OKLab distances times 100: about 2 is just visible side by side, 10 is safe for thin lines that cross.
  it("is six with every look, and never do two funds have the same color, even with forty", () => {
    for (const paints of sets.slice(1, 6)) expect(closest(paints).normal, String(paints.length)).toBeGreaterThan(10);
    expect(closest(set(15)).normal).toBeGreaterThan(5);
    expect(closest(set(24)).normal).toBeGreaterThan(3.5);
    expect(closest(everySet.at(-1) ?? []).normal).toBeGreaterThan(2);
    expect(smallest(set(8))).toBeGreaterThan(7);
  });
});
