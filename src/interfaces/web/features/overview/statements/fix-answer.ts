import type { Holding } from "../../../../../core/portfolio/ledger";
import { type EuroCents, ZERO_CENTS, parseTypedAmount } from "../../../../../core/values/money";
import { isUnusableAmount } from "../../../presentation/amount-field";
import { typedAmount } from "../../../presentation/figures/italian-decimal";

/** Whether money went in, came out, both or neither, in the words of the panel's question. */
export type Way = "none" | "in" | "out" | "both";

/** What the panel holds: the answer as typed, not yet read as amounts. */
export interface FixAnswer {
  /** What the fund was worth, as typed. */
  readonly value: string;
  readonly way: Way;
  readonly added: string;
  readonly received: string;
  readonly comment: string;
}

/** The answer a saved holding already gives. */
export function savedAnswer(holding: Holding): FixAnswer {
  const { moneyIn, moneyOut } = holding;
  const oneWay: Way = moneyIn !== 0 ? "in" : moneyOut !== 0 ? "out" : "none";
  return {
    value: typedAmount(holding.value),
    way: moneyIn !== 0 && moneyOut !== 0 ? "both" : oneWay,
    added: moneyIn === 0 ? "" : typedAmount(moneyIn),
    received: moneyOut === 0 ? "" : typedAmount(moneyOut),
    comment: holding.comment,
  };
}

/** The amounts the answer means, or null while one it asks for is missing or unreadable. */
export function answeredMoney(answer: FixAnswer): { moneyIn: EuroCents; moneyOut: EuroCents } | null {
  const read = (asked: boolean, text: string): EuroCents | null => {
    if (!asked) return ZERO_CENTS;
    return isUnusableAmount(text) ? null : parseTypedAmount(text);
  };
  const moneyIn = read(answer.way === "in" || answer.way === "both", answer.added);
  const moneyOut = read(answer.way === "out" || answer.way === "both", answer.received);
  return moneyIn === null || moneyOut === null ? null : { moneyIn, moneyOut };
}

/** The value the answer means, or null while it is missing or unreadable. A sold fund's value is nothing. */
export function answeredValue(holding: Holding, answer: FixAnswer): EuroCents | null {
  if (holding.status === "closed") return holding.value;
  return isUnusableAmount(answer.value) ? null : parseTypedAmount(answer.value);
}

/** A sold fund takes money only with a word on what it was, as the saved rules ask. */
export function needsWords(holding: Holding, answer: FixAnswer): boolean {
  return holding.action === "Closed" && (answer.way === "out" || answer.way === "both");
}
