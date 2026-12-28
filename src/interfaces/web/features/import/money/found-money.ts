import type { FundCommand, PlanRow } from "../../../../../core/statements/import-plan";
import {
  type ListedShares,
  type ShareMove,
  paidForShares,
  shareMove,
} from "../../../../../core/statements/share-moves";
import type { ReviewStatement } from "../../../../../applications/import/import-model";
import type { EuroCents } from "../../../../../core/values/money";
import { isUnusableAmount } from "../../../presentation/amount-field";
import type { Answer } from "../cash-answers";
import { typedAmount } from "../../../presentation/figures/italian-decimal";

/** What the files say about the money of one fund on one statement. Offered in its fields, never saved unasked (FD-040). */
export interface FoundMoney {
  /** Since the statement before; null where the fund was not held on both. */
  readonly move: ShareMove | null;
  /** What all its shares cost, for a fund seen for the first time or held again. */
  readonly paid: EuroCents | null;
  readonly shares: string | null;
  readonly cost: string | null;
}

export function foundMoney(row: PlanRow, before: ListedShares | undefined, now: ListedShares | undefined): FoundMoney {
  return {
    move: row.detected === "Held" ? shareMove(before, now, row.isin, row.value) : null,
    paid: now === undefined ? null : paidForShares(now, row.isin),
    shares: now?.units[row.isin] ?? null,
    cost: now?.costs?.[row.isin] ?? null,
  };
}

/** The amounts the files can fill in for a fund. A sale leaves its amount empty: the file does not say what was paid. */
export function offeredAnswer(row: PlanRow, found: FoundMoney): Partial<Answer> {
  const { move, paid } = found;
  if (row.detected === "Opening") return paid === null ? {} : { opening: typedAmount(paid) };
  if (row.detected === "New" || row.detected === "Reappeared")
    return paid === null ? {} : { moneyIn: typedAmount(paid) };
  return move?.kind === "more" && move.added !== null ? { moneyIn: typedAmount(move.added) } : {};
}

/** Whether the share count of a fund says that shares were bought or sold. */
export const countChanged = ({ move }: FoundMoney): boolean => move?.kind === "more" || move?.kind === "fewer";

/** The amount of one field that is not empty and cannot be used, which is said at once. An empty one is still a question. */
export const unusable = (text: string): boolean => text.trim() !== "" && isUnusableAmount(text);

/** The words that say where a filled amount comes from, so nobody takes it for something the bank wrote. */
export const FOUND_TEXT = {
  added: "Worked out from the average cost. Correct it if you paid a fee, or enter 0 if no money was added.",
  addedUnknown: "The file gives no cost in euros, so FolioDash cannot work it out. Enter 0 if no money was added.",
  received: "The whole amount paid to you. The file does not say it.",
  bought: "Worked out from the shares and the average cost. Correct it if you paid a fee. Include money switched in.",
} as const;

/** The shares of a statement under the identities the history knows its funds by. */
export function sharesUnder(
  shares: ListedShares | undefined,
  joined: readonly Pick<FundCommand, "isin" | "listedAs">[],
): ListedShares | undefined {
  if (shares === undefined || joined.length === 0) return shares;
  const known = new Map(joined.map(({ isin, listedAs }) => [listedAs, isin]));
  const under = (figures: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries(Object.entries(figures).map(([isin, figure]) => [known.get(isin) ?? isin, figure]));
  return { units: under(shares.units), ...(shares.costs === undefined ? {} : { costs: under(shares.costs) }) };
}

/** The statement as it is saved. The shares stay where they are kept already: in the bank's own sheet beside it. */
export function withoutShares(statement: ReviewStatement): Omit<ReviewStatement, "shares"> {
  const { funds, fundsSubtotal, categories, total, adjustments } = statement;
  return { funds, fundsSubtotal, categories, total, adjustments };
}
