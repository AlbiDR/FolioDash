import type { Holding, Snapshot } from "../../../../core/portfolio/ledger";
import type { FundChange, StatementCorrection } from "../../../../core/statements/statement-change";
import { fundIdFor } from "../../../../core/values/isin";
import { parseTypedAmount, ZERO_CENTS } from "../../../../core/values/money";
import { isUnusableAmount } from "../amount-field";
import type { FixFund } from "./corrections";
import { answeredMoney, answeredOpening, answeredValue, type FixAnswer, needsWords, savedAnswer } from "./fix-answer";

/** A fund the statement missed, as typed. */
export interface AddedFund {
  readonly name: string;
  readonly isin: string;
  readonly paid: string;
  readonly value: string;
}

/** What one fund's answer amounts to: nothing changed, something to send, or something still to be put right. */
export type Drafted =
  | { readonly state: "same" | "unready" }
  | {
      readonly state: "changed";
      readonly change?: FundChange;
      readonly correction?: StatementCorrection;
      /** Whether any figure moves, rather than only the words. */
      readonly figures: boolean;
    };

const UNREADY: Drafted = { state: "unready" };

const read = (text: string) => (isUnusableAmount(text) ? null : parseTypedAmount(text));

function fated(isin: string, holding: Holding, answer: FixAnswer): Drafted {
  const changed = (change: FundChange, correction?: StatementCorrection): Drafted => ({
    state: "changed",
    change,
    ...(correction === undefined ? {} : { correction }),
    figures: true,
  });
  if (answer.fate === "removed") return changed({ kind: "remove", isin });
  if (answer.fate === "sold") {
    const moneyOut = read(answer.received);
    const moneyIn = answer.way === "in" || answer.way === "both" ? read(answer.added) : ZERO_CENTS;
    if (moneyOut === null || moneyIn === null) return UNREADY;
    // The sale keeps the money saved as put in, so another figure typed here is a correction of its own.
    const correction = { isin, value: ZERO_CENTS, moneyIn, moneyOut, comment: answer.comment };
    return changed({ kind: "sold", isin, moneyOut }, moneyIn === holding.moneyIn ? undefined : correction);
  }
  const value = read(answer.value);
  if (value === null) return UNREADY;
  if (answer.fate === "rebought") {
    const moneyIn = read(answer.added);
    return moneyIn === null ? UNREADY : changed({ kind: "rebought", isin, value, moneyIn });
  }
  // Undoing a sale clears what was got back, so money typed since is a correction of its own.
  const money = answeredMoney(answer);
  if (money === null) return UNREADY;
  const moved = money.moneyIn !== holding.moneyIn || money.moneyOut !== 0;
  return changed({ kind: "kept", isin, value }, moved ? { isin, value, ...money, comment: "" } : undefined);
}

/** On the first statement: the value, and what had been put in by then. */
function openingDrafted(isin: string, holding: Holding, answer: FixAnswer): Drafted {
  const value = answeredValue(holding, answer);
  const opening = answeredOpening(holding, answer);
  if (value === null || opening === null) return UNREADY;
  const moved = opening !== holding.netInvested;
  if (value === holding.value && !moved) return { state: "same" };
  const { moneyIn, moneyOut, comment } = holding;
  const correction = { isin, value, moneyIn, moneyOut, comment };
  return {
    state: "changed",
    correction: moved ? { ...correction, openingNetInvested: opening } : correction,
    figures: true,
  };
}

function drafted(isin: string, holding: Holding, answer: FixAnswer): Drafted {
  if (answer.fate !== undefined) return fated(isin, holding, answer);
  if (holding.action === "Start") return openingDrafted(isin, holding, answer);
  const money = answeredMoney(answer);
  const value = answeredValue(holding, answer);
  const comment = answer.comment.trim();
  if (money === null || value === null) return UNREADY;
  const figures = value !== holding.value || money.moneyIn !== holding.moneyIn || money.moneyOut !== holding.moneyOut;
  if (!figures && comment === holding.comment) return { state: "same" };
  if (needsWords(holding, answer) && comment === "") return UNREADY;
  return { state: "changed", correction: { isin, value, ...money, comment }, figures };
}

/** Every fund of the statement, each with what was typed for it. */
export function draftsOf(snapshot: Snapshot, funds: readonly FixFund[], answers: Readonly<Record<string, FixAnswer>>) {
  return funds.flatMap((fund) => {
    const holding = snapshot.holdings[fund.isin];
    if (holding === undefined) return [];
    const answer = answers[fund.isin] ?? savedAnswer(holding);
    return [{ fund, holding, answer, drafted: drafted(fund.isin, holding, answer) }];
  });
}

/** The added fund as a change to send, or null while something it asks for is missing or unreadable. */
export function addedChange(added: AddedFund): Extract<FundChange, { kind: "add" }> | null {
  const moneyIn = read(added.paid);
  const value = read(added.value);
  if (added.name.trim() === "" || fundIdFor(added.isin, added.name.trim()) === null) return null;
  if (moneyIn === null || value === null) return null;
  return { kind: "add", isin: added.isin, name: added.name, moneyIn, value };
}
