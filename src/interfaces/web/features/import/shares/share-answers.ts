import type { FundCommand } from "../../../../../core/statements/import-plan";
import type { StatementSource } from "../../../../../applications/ledger/ledger-service";

/** How many shares of a fund are held and what one cost on average, as a person types them; null where not known. */
export interface SharePosition {
  readonly shares: string | null;
  readonly cost: string | null;
}
export type SharePositions = Readonly<Record<string, SharePosition>>;

/**
 * The shares of a statement typed by hand. A figure left empty stays what the last statement said as long as no money went
 * in or out of its fund. Buying changes both figures and selling only the count, so a fund that money moved for is asked.
 */
export interface ShareReview {
  /** What was typed for each fund on this statement. */
  readonly typed: SharePositions;
  /** What the last statement lists for each fund. */
  readonly last: SharePositions;
  /** The statement to save, with the figures the review settled on. */
  readonly source: (settled: SharePositions) => StatementSource | null;
}

/** What was answered for a fund that money moved for, as typed; empty where left out. */
interface ShareAnswer {
  readonly shares: string;
  readonly cost: string;
}

const NONE: SharePosition = { shares: null, cost: null };

/** Which figures of a fund the review has to ask for, once its money in and out is known. */
export function sharesToAsk(
  review: Pick<ShareReview, "typed" | "last"> | undefined,
  isin: string,
  moved: { readonly bought: boolean; readonly sold: boolean },
): { readonly shares: boolean; readonly cost: boolean } {
  const typed = review?.typed[isin] ?? NONE;
  const last = review?.last[isin] ?? NONE;
  return {
    shares: (moved.bought || moved.sold) && typed.shares === null && last.shares !== null,
    cost: moved.bought && typed.cost === null && last.cost !== null,
  };
}

/** Each fund's figures as they will be saved, and those among them kept from the last statement. */
export function settleShares(
  review: ShareReview,
  commands: readonly FundCommand[],
  answers: Readonly<Record<string, ShareAnswer>>,
): { readonly settled: SharePositions; readonly kept: SharePositions } {
  const settled: Record<string, SharePosition> = {};
  const kept: Record<string, SharePosition> = {};
  for (const command of commands) {
    const typed = review.typed[command.isin] ?? NONE;
    // A fund that is new, sold or held again has no last count of its own to keep.
    const last = command.action === "Keep" ? (review.last[command.isin] ?? NONE) : NONE;
    const asked = sharesToAsk(review, command.isin, { bought: command.moneyIn > 0, sold: command.moneyOut > 0 });
    const answer = answers[command.isin];
    const settle = (part: keyof SharePosition): string | null =>
      typed[part] ?? (asked[part] ? (answer?.[part].trim() ?? "") || null : last[part]);
    const held = (part: keyof SharePosition): string | null =>
      typed[part] === null && !asked[part] ? last[part] : null;
    settled[command.isin] = { shares: settle("shares"), cost: settle("cost") };
    const own = { shares: held("shares"), cost: held("cost") };
    if (own.shares !== null || own.cost !== null) kept[command.isin] = own;
  }
  return { settled, kept };
}
