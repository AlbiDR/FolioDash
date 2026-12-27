import type { EuroCents } from "../../../../core/values/money";

/** What a fund's gain is measured against, by its name: its net invested, or its total invested once it is sold out. */
export function fundInvested(
  closed: boolean,
  latest: { readonly netInvested: EuroCents | null; readonly totalInvested: EuroCents | null } | null,
): { readonly label: string; readonly cents: EuroCents | null } {
  return closed
    ? { label: "Total invested", cents: latest?.totalInvested ?? null }
    : { label: "Net invested", cents: latest?.netInvested ?? null };
}
