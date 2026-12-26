/**
 * The color of one fund. A held fund has color `slot`, counted from 1, of the set for `of` funds (`--fund-5-2`). A sold fund is gray:
 * `shade` says where between the two fixed grays, from 0 (`--fund-sold-strong`) to 1 (`--fund-sold-soft`). Which fund has
 * which color is decided in one place, features/overview/model/fund-colors.ts.
 */
export type FundColor =
  | { readonly kind: "held"; readonly of: number; readonly slot: number }
  | { readonly kind: "sold"; readonly shade: number };

/**
 * The class that gives a mark its fund's color as `--series-color` (charts.css). `fundStyle` always goes with it.
 *
 * @catalogue Charts
 * @instead a fund's color token written by hand
 */
export function fundClass(color: FundColor | undefined): string {
  return color?.kind === "held" ? "fund-held" : "fund-sold";
}

/** The style that goes with `fundClass`: a held fund's color token, or a sold fund's shade between the two grays. */
export function fundStyle(color: FundColor | null | undefined): Readonly<Record<string, string>> {
  if (color === undefined || color === null) return {};
  return color.kind === "held"
    ? { "--fund-color": `var(--fund-${String(color.of)}-${String(color.slot)})` }
    : { "--fund-shade": `${String(Math.round(color.shade * 1000) / 10)}%` };
}
