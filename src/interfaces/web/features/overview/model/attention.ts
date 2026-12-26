import { daysBetween, formatDateLong, type IsoDate } from "../../../../../core/values/iso-date";
import { unresolvedSaveText } from "../../../presentation/unresolved-save-text";
import type { OverviewModel } from "./overview-model";

/**
 * A statement is due once the latest one is older than a month and a little more, since an export can fall on any
 * day of the month. This only decides when to remind: nothing is calculated from it.
 */
export const STATEMENT_DUE_AFTER_DAYS = 35;

export interface AttentionItem {
  readonly id: "pending-change" | "statement-due";
  readonly message: string;
  readonly action: string;
  readonly href: string;
}

/**
 * What the Portfolio asks the person to do next, most urgent first. Demonstration data asks for nothing: its dates
 * are synthetic, so an old one is not a task. An unconfirmed history change comes first because it must be checked
 * before another statement is saved.
 */
export function portfolioAttention(input: {
  readonly source: OverviewModel["source"];
  readonly lastStatement: IsoDate | undefined;
  readonly today: IsoDate;
  readonly pendingChange: boolean;
}): AttentionItem[] {
  if (input.source !== "recorded") return [];
  const items: AttentionItem[] = [];
  if (input.pendingChange) {
    items.push({
      id: "pending-change",
      message: unresolvedSaveText.historyInOverview,
      action: "Check it",
      href: "#connection",
    });
  }
  if (input.lastStatement !== undefined) {
    const age = daysBetween(input.lastStatement, input.today);
    if (age > STATEMENT_DUE_AFTER_DAYS) {
      items.push({
        id: "statement-due",
        message: `Your latest statement is ${String(age)} days old (${formatDateLong(input.lastStatement)}). Add the next one to keep these figures current.`,
        action: "Add statement",
        href: "#import",
      });
    }
  }
  return items;
}
