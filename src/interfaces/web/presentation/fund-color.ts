/**
 * The color of one fund. A held fund has one of the fund colors, by its slot from 1 (`--fund-1`). A sold fund is gray:
 * `shade` says where between the two fixed grays, from 0 (`--fund-sold-strong`) to 1 (`--fund-sold-soft`). Which fund has
 * which color is decided in one place, features/overview/model/fund-colors.ts.
 */
export type FundColor =
  { readonly kind: "held"; readonly slot: number } | { readonly kind: "sold"; readonly shade: number };

/**
 * The class that gives a mark its fund's color as `--series-color` (charts.css). `fundStyle` goes with it.
 *
 * @catalogue Charts
 * @instead a `fund-N` class or a fund's color token written by hand
 */
export function fundClass(color: FundColor | undefined): string {
  return color?.kind === "held" ? `fund-${String(color.slot)}` : "fund-sold";
}

/** The style that goes with `fundClass`: a sold fund's shade, which depends on how many funds were sold. */
export function fundStyle(color: FundColor | null | undefined): Readonly<Record<string, string>> {
  return color?.kind === "sold" ? { "--fund-shade": `${String(Math.round(color.shade * 1000) / 10)}%` } : {};
}
