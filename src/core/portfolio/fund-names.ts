import type { Fund } from "./ledger";

/** The two names every screen shows for a fund. Display text only: identity stays the ISIN (FIN-1). */
export interface FundNames {
  /** The short name used everywhere a fund is named: share bar, chart keys, By fund, the Fund page title. */
  readonly short: string;
  /** The bank's own product name at first sight, shown under the short name in Holdings. */
  readonly full: string;
}

/**
 * The one place a fund's short name comes from. Today it is the ledger's shown name, which the import takes from the
 * statement's full name unless a preferred name was given then, so with no preference it is the full name as the bank
 * wrote it. A rule that drops words from the full name, and a stored user-edited nickname, are later owner decisions
 * (see docs/design/portfolio-mobile-redesign.md, "Nicknames"); when one is taken it changes this function only. Two
 * funds may share a short name.
 */
export function fundNames(fund: Pick<Fund, "name" | "fullName">): FundNames {
  return { short: fund.name, full: fund.fullName };
}
