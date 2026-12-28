import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { type FundCommand, planImport } from "../../../../../core/statements/import-plan";
import { shownIsin } from "../../../../../core/values/isin";
import type { EuroCents } from "../../../../../core/values/money";
import type { ReviewFund, ReviewStatement } from "../../../../../applications/import/import-model";

/** The answer that a fund typed by name is none of the file's funds. Any other answer is the ISIN of the one it is. */
export const TWO_FUNDS = "two-funds";

/** A fund the history knows only by its name, missing from a bank file that lists funds the history does not know. */
export interface SameFund {
  readonly isin: string;
  readonly name: string;
  readonly lastValue: EuroCents;
  readonly candidates: readonly ReviewFund[];
  readonly answer: string;
  /** It is on a month typed by hand, whose fund takes the ISIN once the person says that they are the same. */
  readonly typed?: boolean;
}

/**
 * Which of a file's funds are ones the history knows by name (FD-039). What was said before is used without asking
 * again; the rest is asked, before any question about money, and never settled by a likeness of names.
 */
export function sameFunds(
  ledger: LedgerState,
  statement: ReviewStatement,
  /** Funds known by name, by the ISIN they were listed under before. */
  known: Readonly<Record<string, string>>,
  answers: Readonly<Record<string, string>>,
): { readonly asked: readonly SameFund[]; readonly joined: readonly Pick<FundCommand, "isin" | "listedAs">[] } {
  const rows = planImport(ledger, statement);
  const latest = ledger.snapshots.at(-1);
  const missing = rows.filter((row) => row.detected === "Missing" && shownIsin(row.isin) === null);
  const unknown = rows.filter((row) => row.detected === "New" && shownIsin(row.isin) !== null).map((row) => row.isin);
  const before = unknown.flatMap((isin) => {
    const fund = known[isin];
    return fund !== undefined && missing.some((row) => row.isin === fund) ? [{ isin: fund, listedAs: isin }] : [];
  });
  const free = unknown.filter((isin) => !before.some((item) => item.listedAs === isin));
  const open = missing.filter((row) => !before.some((item) => item.isin === row.isin));
  if (free.length === 0) return { asked: [], joined: before };
  const taken = (isin: string, by: string): boolean =>
    open.some((row) => row.isin !== by && answers[row.isin] === isin);
  const asked = open.map((row): SameFund => {
    const candidates = statement.funds.filter((fund) => free.includes(fund.isin) && !taken(fund.isin, row.isin));
    const answer = answers[row.isin] ?? "";
    return {
      isin: row.isin,
      name: row.name,
      lastValue: latest?.holdings[row.isin]?.value ?? (0 as EuroCents),
      candidates,
      answer: answer === TWO_FUNDS || candidates.some((fund) => fund.isin === answer) ? answer : "",
    };
  });
  const joined = asked.flatMap(({ isin, answer }) =>
    answer === "" || answer === TWO_FUNDS ? [] : [{ isin, listedAs: answer }],
  );
  // One whose every candidate went to another fund has nothing left to be asked.
  return { asked: asked.filter((fund) => fund.candidates.length > 0), joined: [...before, ...joined] };
}
