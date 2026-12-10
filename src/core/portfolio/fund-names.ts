import type { Fund } from "./ledger";

/** The two names every screen shows for a fund. Display text only: identity stays the ISIN (FIN-1). */
export interface FundNames {
  /** The short name used everywhere a fund is named: share bar, chart keys, By fund, the Fund page title. */
  readonly short: string;
  /** The bank's own product name at first sight, shown under the short name in Holdings. */
  readonly full: string;
}

/** Words a bank adds for the share class, the legal form or the currency: they tell funds apart for an accountant, not for a reader. */
const NOISE = new Set([
  "ucits",
  "etf",
  "etc",
  "etn",
  "sicav",
  "plc",
  "acc",
  "accumulating",
  "accumulation",
  "capitalisation",
  "cap",
  "dist",
  "distributing",
  "distribution",
  "usd",
  "eur",
  "gbp",
  "chf",
  "hedged",
]);
/** A nickname is at most this many words, so it fits a legend, a share bar and a list row. */
const NICKNAME_WORDS = 3;

/**
 * A short name derived from a bank's full product name (owner decision 2026-12-10: derived by default). It drops what is
 * in brackets, the words in `NOISE`, and a share class ("Class R", or a single capital letter at the end of a long name), then keeps
 * the first three words. For example "Vanguard FTSE All-World UCITS ETF USD Acc" becomes "Vanguard FTSE All-World" and
 * "Demo Global Equity Fund, Class R Accumulating" becomes "Demo Global Equity". A name with nothing left after the
 * cleaning, or that is already short, is returned as it was written. Pure display text: never a key (FIN-1).
 */
export function deriveNickname(fullName: string): string {
  const words = fullName
    .replace(/\([^)]*\)/gu, " ")
    .split(/[\s,;]+/u)
    .filter((word) => word !== "");
  const kept: string[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index] ?? "";
    if (word.toLowerCase() === "class") {
      index += 1;
      continue;
    }
    if (NOISE.has(word.toLowerCase())) continue;
    kept.push(word);
  }
  const last = kept.at(-1);
  // A trailing capital letter is a share class only where there are more words than a nickname holds: "Demo Fund A" and "Demo Fund B" stay apart.
  if (kept.length > NICKNAME_WORDS && last !== undefined && /^[A-Z]$/u.test(last)) kept.pop();
  const nickname = kept.slice(0, NICKNAME_WORDS).join(" ");
  return nickname === "" ? fullName.trim() : nickname;
}

/**
 * The one place a fund's short name comes from. A name the user chose at import (the shown name differs from the bank's
 * full name) is kept as it is: it already is the nickname. With no preference the shown name is the full name as the
 * bank wrote it, and the short name is derived from it. A stored, user-edited nickname is a later owner decision with
 * its own record and migration plan (docs/design/portfolio-mobile-redesign.md, "Nicknames"); when one is taken it
 * changes this function only. Two funds may share a short name.
 */
export function fundNames(fund: Pick<Fund, "name" | "fullName">): FundNames {
  return { short: fund.name === fund.fullName ? deriveNickname(fund.fullName) : fund.name, full: fund.fullName };
}
