import type { Fund } from "../../../../../core/portfolio/ledger";
import { averagePaid } from "../../../../../core/statements/share-moves";
import { stepResult } from "../../../../../core/statements/statement-step";
import { compareDecimals, parseDecimal } from "../../../../../core/values/decimal";
import { type EuroCents, parseItalianAmount, ZERO_CENTS } from "../../../../../core/values/money";
import { type Answer, BLANK } from "../cash-answers";
import {
  figureProblem,
  isUnreadableFigure,
  italianDecimal,
  plainDecimal,
} from "../../../presentation/figures/italian-decimal";
import type { SharePosition } from "./manual-statement";

/** What a person can say happened to a fund they held. Each one asks only for the figures that belong to it. */
export type Happened = "bought" | "sold" | "soldAll" | "paidOut" | "freeShares" | "both";
/** The three usual ones have a button of their own, and the rare ones stand together behind the fourth. */
export type Usual = Extract<Happened, "bought" | "sold" | "soldAll">;
export type Rare = Exclude<Happened, Usual>;

/** What is typed for one fund, whichever kind. */
export interface TypedFigures {
  /** What the fund is worth on the statement's date. */
  readonly amount: string;
  readonly shares: string;
  /** What one share cost on average, typed only to put right what was worked out. */
  readonly cost: string;
}

/** What is typed for a fund the portfolio already holds. */
export interface HeldDraft extends TypedFigures {
  /** Ticked on the first step: something was bought, sold or paid out in this fund. */
  readonly moved: boolean;
  /** What was pressed on its card. Nothing is chosen for the person. */
  readonly happened: Usual | "other" | "";
  readonly other: Rare | "";
  readonly added: string;
  readonly takenOut: string;
}

export const UNTOUCHED: HeldDraft = {
  moved: false,
  happened: "",
  other: "",
  added: "",
  takenOut: "",
  amount: "",
  shares: "",
  cost: "",
};

/** One fund of the last statement and what is said about it now. */
export interface HeldEntry extends HeldDraft {
  readonly kind: "held";
  readonly id: string;
  readonly fund: Fund;
  /** Its value, shares and cost on the last statement. */
  readonly before: EuroCents;
  readonly position: SharePosition;
}

/** The part of a card that something is wrong with or missing from. */
export type EntryPart = "name" | "isin" | "happened" | "added" | "takenOut" | "paid" | "amount" | "shares" | "cost";

/** A count that goes against what was said happened. It is said and never refused: only the person knows. */
export interface ShareDoubt {
  readonly said: "bought" | "sold" | "freeShares";
  /** The count of the last statement, as a person reads it. */
  readonly had: string;
}

/** What the figures typed for one fund come to. */
export interface EntryReading {
  readonly problems: Readonly<Partial<Record<EntryPart, string>>>;
  /** What the fund gained or lost itself. Null while a figure is missing. */
  readonly result: EuroCents | null;
  /** Its shares and their cost as they will be saved, null where not known. */
  readonly position: SharePosition;
  /** What one share cost on average, worked out from what was said. Null where it cannot be known. */
  readonly average: string | null;
  readonly doubt: ShareDoubt | null;
}

const AMOUNT = "Use a comma for cents, for example 1.000,50.";
const NOTHING: SharePosition = { shares: null, cost: null };

/** An amount as typed: nothing, unreadable, or a figure. */
export function amountOf(text: string, belowZero = false): EuroCents | "none" | "unreadable" {
  if (text.trim() === "") return "none";
  const cents = parseItalianAmount(text);
  return cents === null || (cents < 0 && !belowZero) ? "unreadable" : cents;
}
export const isAmount = (read: EuroCents | "none" | "unreadable"): read is EuroCents => typeof read === "number";
/** What is wrong with an amount that has to be there, or undefined when it can be used. */
export function amountProblem(read: EuroCents | "none" | "unreadable", missing: string): string | undefined {
  return read === "none" ? missing : read === "unreadable" ? AMOUNT : undefined;
}

export function figureProblems(typed: Pick<TypedFigures, "shares" | "cost">): Partial<Record<EntryPart, string>> {
  return {
    ...(isUnreadableFigure(typed.shares) && { shares: figureProblem(typed.shares, "12,5", "a number") }),
    ...(isUnreadableFigure(typed.cost) && { cost: figureProblem(typed.cost, "45,67", "an amount") }),
  };
}

/** What was said happened to a fund. Null while that is open, also for a fund nothing was ticked for. */
export function happenedTo(fund: HeldDraft): Happened | null {
  if (!fund.moved) return null;
  return (fund.happened === "other" ? fund.other : fund.happened) || null;
}

const buys = (happened: Happened | null): boolean => happened === "bought" || happened === "both";
const pays = (happened: Happened | null): boolean =>
  happened === "sold" || happened === "soldAll" || happened === "paidOut" || happened === "both";

/** Which boxes a fund's card has. A box that is not there is never read, whatever was typed in it before. */
export function boxesOf(entry: HeldEntry): Readonly<Record<"added" | "takenOut" | "amount" | "shares", boolean>> {
  const happened = happenedTo(entry);
  return {
    added: buys(happened),
    takenOut: pays(happened),
    amount: !entry.moved || (happened !== null && happened !== "soldAll"),
    // A known count changes only where something happened to the shares. Otherwise it is the one that is known, and a
    // box for it would only be a way to get it wrong. One that is not known yet can always be added.
    shares: entry.moved
      ? happened !== null && happened !== "soldAll" && happened !== "paidOut"
      : entry.position.shares === null,
  };
}

/** Whether what one share cost can be typed: where the shares changed or were not known, and a count is there. */
export function asksAverage(entry: HeldEntry): boolean {
  return boxesOf(entry).shares && happenedTo(entry) !== "sold" && plainDecimal(entry.shares) !== null;
}

function doubtOf(happened: Happened | null, typed: string | null, last: string | null): ShareDoubt | null {
  if (happened !== "bought" && happened !== "sold" && happened !== "freeShares") return null;
  const [now, before] = [parseDecimal(typed ?? ""), parseDecimal(last ?? "")];
  if (now === null || before === null) return null;
  const more = compareDecimals(now, before);
  return (happened === "sold" ? more >= 0 : more <= 0) ? { said: happened, had: italianDecimal(last ?? "") } : null;
}

/** The shares and their cost after what happened, and what of it was worked out. */
function sharesAfter(entry: HeldEntry, paid: EuroCents | null): Pick<EntryReading, "position" | "average" | "doubt"> {
  const happened = happenedTo(entry);
  const { position: last } = entry;
  const same = { average: null, doubt: null };
  if (entry.moved && (happened === null || happened === "soldAll")) return { position: NOTHING, ...same };
  if (!boxesOf(entry).shares) return { position: last, ...same };
  const [now, had, cost] = [entry.shares, last.shares, last.cost].map((text) => plainDecimal(text ?? undefined));
  const shares = now === null || now === undefined ? null : entry.shares.trim();
  // Selling leaves what one share cost as it was, also where the count after it is not said.
  const doubt = doubtOf(happened, now ?? null, had ?? null);
  if (happened === "sold") return { position: { shares, cost: last.cost }, average: null, doubt };
  const known = had != null && cost != null && now != null && doubt === null;
  const worked =
    known && (happened === "freeShares" || (happened === "bought" && paid !== null))
      ? averagePaid({ shares: had, cost }, happened === "bought" ? (paid ?? ZERO_CENTS) : ZERO_CENTS, now)
      : null;
  const average = worked === null ? null : italianDecimal(worked, 2);
  const typed = plainDecimal(entry.cost) === null ? null : entry.cost.trim();
  return { position: { shares, cost: shares === null ? null : (typed ?? average) }, average, doubt };
}

export function readHeld(entry: HeldEntry): EntryReading {
  const happened = happenedTo(entry);
  const boxes = boxesOf(entry);
  const problems: Partial<Record<EntryPart, string>> = {};
  const say = (part: EntryPart, words: string | undefined): void => {
    if (words !== undefined) problems[part] = words;
  };
  if (entry.moved && happened === null)
    say("happened", entry.happened === "other" ? "Choose what happened." : "Choose what you did.");
  const [added, takenOut, amount] = [amountOf(entry.added), amountOf(entry.takenOut), amountOf(entry.amount)];
  if (boxes.added)
    say(
      "added",
      added === 0
        ? 'Enter an amount above zero. For shares you did not pay for, press "Other".'
        : amountProblem(added, "Enter how much you paid."),
    );
  if (boxes.takenOut)
    say(
      "takenOut",
      happened === "soldAll"
        ? amountProblem(takenOut, "Enter how much you received. Enter 0 if it was nothing.")
        : takenOut === 0
          ? "Enter an amount above zero."
          : amountProblem(takenOut, "Enter how much you received."),
    );
  // Only a fund nothing happened in may keep its value unsaid: it is then the same as on the last statement.
  if (boxes.amount && (entry.moved || amount !== "none"))
    say("amount", amountProblem(amount, "Enter what it is worth now."));
  if (boxes.shares) {
    const { shares, cost } = figureProblems(entry);
    say(
      "shares",
      shares ?? (happened === "freeShares" && entry.shares.trim() === "" ? "Enter how many you have now." : undefined),
    );
    if (asksAverage(entry)) say("cost", cost);
  }
  const moneyIn = !boxes.added ? ZERO_CENTS : isAmount(added) && added > 0 ? added : null;
  const moneyOut = !boxes.takenOut
    ? ZERO_CENTS
    : isAmount(takenOut) && (takenOut > 0 || happened === "soldAll")
      ? takenOut
      : null;
  const now =
    happened === "soldAll"
      ? ZERO_CENTS
      : amount === "none" && !entry.moved
        ? entry.before
        : isAmount(amount)
          ? amount
          : null;
  return {
    problems,
    result:
      (entry.moved && happened === null) || now === null || moneyIn === null || moneyOut === null
        ? null
        : stepResult({ before: entry.before, moneyIn, moneyOut, now }),
    ...sharesAfter(entry, moneyIn),
  };
}

/** The same answers the review of a bank file asks for, already given on the way here. */
export function heldAnswer(entry: HeldEntry): Answer {
  const happened = happenedTo(entry);
  return {
    ...BLANK,
    sold: happened === "soldAll" ? "yes" : "",
    moneyIn: buys(happened) ? entry.added : "0",
    moneyOut: pays(happened) ? entry.takenOut : "0",
  };
}
