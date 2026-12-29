import type { Holding } from "../../../../core/portfolio/ledger";
import { type EuroCents, ZERO_CENTS, parseTypedAmount } from "../../../../core/values/money";
import { isUnusableAmount } from "../amount-field";
import { typedAmount } from "../figures/italian-decimal";

/** Whether money went in, came out, both or neither, in the words of the panel's question. */
export type Way = "none" | "in" | "out" | "both";

/** What the panel's question offers for a fund held on the statement. Selling all of it is a fate, the rest is money. */
export type Trade = Way | "soldAll";

/** What is said happened to the fund on this statement, where that differs from what is saved. */
export type Fate = "sold" | "kept" | "rebought" | "removed";

/** What the panel holds: the answer as typed, not yet read as amounts. */
export interface FixAnswer {
  /** What the fund was worth, as typed. */
  readonly value: string;
  /** What had been put in by the first statement, as typed. Asked there only, in place of money in or out. */
  readonly opening: string;
  readonly way: Way;
  readonly added: string;
  readonly received: string;
  readonly comment: string;
  readonly fate?: Fate | undefined;
  /** What was typed before the fate was said, so taking it back loses nothing. */
  readonly before?: FixAnswer | undefined;
}

/** The answer a saved holding already gives. */
export function savedAnswer(holding: Holding): FixAnswer {
  const { moneyIn, moneyOut } = holding;
  const oneWay: Way = moneyIn !== 0 ? "in" : moneyOut !== 0 ? "out" : "none";
  return {
    value: typedAmount(holding.value),
    opening: typedAmount(holding.netInvested),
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

/**
 * The opening amount the answer means, or null while it is missing or unreadable. A saved one can be below zero, which
 * cannot be typed, so it stands as long as it is left alone.
 */
export function answeredOpening(holding: Holding, answer: FixAnswer): EuroCents | null {
  if (answer.opening === typedAmount(holding.netInvested)) return holding.netInvested;
  return isUnusableAmount(answer.opening) ? null : parseTypedAmount(answer.opening);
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

/** The answer a fate starts from: what it asks for is blank, the rest is as saved or, for a sale, as typed. */
export function fatedAnswer(holding: Holding, fate: Fate, typed: FixAnswer): FixAnswer {
  const saved = { ...savedAnswer(holding), fate, before: typed };
  const paidIn: Way = holding.moneyIn === 0 ? "none" : "in";
  // Money put in on this statement stays part of a sale.
  if (fate === "sold") return { ...typed, fate, before: typed, received: "" };
  if (fate === "kept") return { ...saved, value: "", way: paidIn, received: "", comment: "" };
  if (fate === "rebought") return { ...saved, value: "", added: "" };
  return saved;
}

/** Keeps the amount typed for the other direction, so a wrong choice of direction costs one press. */
export function turned(answer: FixAnswer, way: Way): FixAnswer {
  return {
    ...answer,
    way,
    added: way === "in" && answer.added === "" ? answer.received : answer.added,
    received: way === "out" && answer.received === "" ? answer.added : answer.received,
  };
}

/** The answer once the question is answered. Going back from having sold all of it brings back what was typed before. */
export function traded(holding: Holding, answer: FixAnswer, trade: Trade): FixAnswer {
  const sold = answer.fate === "sold";
  if (trade === "soldAll") return sold ? answer : fatedAnswer(holding, "sold", answer);
  return turned(sold ? (answer.before ?? savedAnswer(holding)) : answer, trade);
}
