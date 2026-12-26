import { FUND_COLOR_SETS, FUND_COLOR_SLOTS } from "../../src/interfaces/web/features/overview/model/fund-colors.ts";
import { continued, type FundPaint, fundSet } from "./fund-palette.ts";

/** Every set by its number of funds, the last one continued. */
export function fundSets(): readonly (readonly FundPaint[])[] {
  return Array.from({ length: FUND_COLOR_SETS }, (_, index) => {
    const own = fundSet(index + 1);
    return index + 1 === FUND_COLOR_SETS ? continued(own, FUND_COLOR_SLOTS) : own;
  });
}

/** The file that holds these sets for the app, src/interfaces/web/presentation/fund-sets.ts. */
export function fundTable(sets: readonly (readonly FundPaint[])[]): string {
  const rows = sets.map(
    (paints) => `  "${paints.map(({ light, dark }) => `${light.slice(1)}${dark.slice(1)}`).join("")}",\n`,
  );
  return `/**
 * The colors of held funds: a set for every number of them, from one, in which the colors are as far apart as a search can
 * make them (scripts/lib/fund-palette.ts, which also says which hues are taken). Twelve digits are one color: its hex in
 * light, then in dark. With more funds than sets, the last set goes on. Written by \`npm run docs:fund-colors\`, never by
 * hand, and read by fund-color.ts alone.
 *
 * @catalogue Charts
 * @instead a color chosen by hand for a fund
 */
export const FUND_SETS: readonly string[] = [
${rows.join("")}];
`;
}
