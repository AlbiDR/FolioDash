import { continued, type FundPaint, fundSet } from "./fund-palette.ts";

const START = "  /* fund colors: start */\n";
const END = "  /* fund colors: end */\n";

/** Every set by its number of funds: one for each number up to `sets`, the last one continued up to `slots` colors. */
export function fundSets(sets: number, slots: number): readonly (readonly FundPaint[])[] {
  return Array.from({ length: sets }, (_, index) => {
    const own = fundSet(index + 1);
    return index + 1 === sets ? continued(own, slots) : own;
  });
}

/** The token file with these sets: `--fund-5-2` is the second color of the set for five funds. */
export function withFundTokens(css: string, sets: readonly (readonly FundPaint[])[]): string {
  const start = css.indexOf(START);
  const end = css.indexOf(END);
  if (start < 0 || end < start) throw new Error("The token file has lost the marks around the fund colors.");
  const lines = sets.flatMap((paints, set) =>
    paints.map(
      ({ light, dark }, index) => `  --fund-${String(set + 1)}-${String(index + 1)}: light-dark(${light}, ${dark});\n`,
    ),
  );
  return css.slice(0, start + START.length) + lines.join("") + css.slice(end);
}
