import { type FundCommand, type PlanRow } from "../../../../core/statements/import-plan";
import { type EuroCents, ZERO_CENTS, parseTypedAmount } from "../../../../core/values/money";

export interface Answer {
  readonly opening: string;
  readonly moneyIn: string;
  readonly moneyOut: string;
  readonly name: string;
  /** For a fund missing from the statement: was it fully sold? */
  readonly sold: "yes" | "no" | "";
  /** For a fund the bank lists at zero value. */
  readonly zero: "keep" | "close";
  /** For a fund that was closed and has value again: is it held again? Null until it is answered. */
  readonly reopen: boolean | null;
}

export const BLANK: Answer = {
  opening: "",
  moneyIn: "",
  moneyOut: "",
  name: "",
  sold: "",
  zero: "keep",
  reopen: null,
};
export interface CashReviewDraft {
  /** What was typed. A field nobody touched is not here, so it shows what the file offers. */
  readonly answers: Readonly<Record<string, Partial<Answer>>>;
  readonly moneyMoved: "yes" | "no" | "";
  /** Whether the person agreed to leave out the categories the reader does not know. */
  readonly leaveOut: boolean;
  /** For a fund typed by name: the ISIN the bank file lists it under, or that it is another fund. */
  readonly same?: Readonly<Record<string, string>>;
}
/** A statement that gives a fund value cannot be saved with that fund closed. */
export const NOT_HELD_AGAIN = "Then this update cannot be saved. Check the file, or choose another one.";
const AMOUNT_HINT = "Type it like 1000,50. Enter 0 if there was none.";
const UNREADABLE_AMOUNT = "That amount cannot be read. Euros have two decimals: type it like 1000,50.";

/** What a fund still misses when it is not said how much money went into it. The bank file and the hand entry say the same. */
export const MISSING_PAID = {
  first: "Enter how much you have put in so far. Enter 0 if it was nothing.",
  later: "Enter how much you put in. Enter 0 if it was nothing.",
} as const;

/** Money moved, and nothing is said about this fund. Never taken as "nothing moved here". */
const MISSING_MOVED =
  'Enter what you added to this fund or received from it. If nothing moved here, press "No money moved for this fund".';

export function amount(text: string): EuroCents | null {
  return text.trim() === "" ? null : parseTypedAmount(text);
}

export interface Built {
  readonly commands: FundCommand[];
  readonly errors: Readonly<Record<string, string>>;
}

export function build(
  rows: readonly PlanRow[],
  answers: Readonly<Record<string, Answer>>,
  moneyMoved: "yes" | "no" | "",
): Built {
  const commands: FundCommand[] = [];
  const errors: Record<string, string> = {};
  for (const row of rows) {
    const answer = answers[row.isin] ?? BLANK;
    const fail = (message: string): void => {
      errors[row.isin] = message;
    };
    const required = (text: string, what: string): EuroCents | null => {
      const value = amount(text);
      if (value === null) fail(`${what}. ${AMOUNT_HINT}`);
      return value;
    };
    /** The other amount of a fund whose first one is given: empty means nothing (0,00), and the field says so. */
    const optional = (text: string): EuroCents | null => {
      if (text.trim() === "") return ZERO_CENTS;
      const value = amount(text);
      if (value === null) fail(UNREADABLE_AMOUNT);
      return value;
    };
    /** Money put into a fund seen for the first time. Never taken as zero: its whole value would then read as gain. */
    const paid = (text: string, missing: string): EuroCents | null => {
      if (text.trim() !== "") return optional(text);
      fail(missing);
      return null;
    };
    const base = { isin: row.isin, comment: "" };

    if (row.detected === "Opening") {
      const opening = paid(answer.opening, MISSING_PAID.first);
      if (opening !== null)
        commands.push({
          ...base,
          action: "Start",
          moneyIn: ZERO_CENTS,
          moneyOut: ZERO_CENTS,
          openingNetInvested: opening,
        });
    } else if (row.detected === "New") {
      const moneyIn = paid(answer.moneyIn, MISSING_PAID.later);
      if (moneyIn !== null) {
        commands.push({
          ...base,
          action: "Add",
          moneyIn,
          moneyOut: ZERO_CENTS,
          ...(answer.name.trim() === "" ? {} : { name: answer.name.trim() }),
        });
      }
    } else if (row.detected === "Closed") {
      commands.push({ ...base, action: "Closed", moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS });
    } else if (row.detected === "Missing") {
      if (answer.sold !== "yes") {
        fail(
          "Confirm whether you sold all of this fund. If you still hold it, go back and include its value or choose a complete statement.",
        );
        continue;
      }
      const proceeds = required(
        answer.moneyOut,
        "Enter the total money received from selling this fund, not just the profit",
      );
      if (proceeds !== null) commands.push({ ...base, action: "Close", moneyIn: ZERO_CENTS, moneyOut: proceeds });
    } else {
      // Held or Reappeared: cash movements depend on the one question above.
      if (row.detected === "Reappeared" && answer.reopen !== true) {
        fail(answer.reopen === false ? NOT_HELD_AGAIN : "Say whether you hold this fund again.");
        continue;
      }
      if (row.detected === "Held" && row.value === 0 && answer.zero === "close") {
        const proceeds = required(
          answer.moneyOut,
          "Enter the total money received from selling this fund, not just the profit",
        );
        if (proceeds !== null) commands.push({ ...base, action: "Close", moneyIn: ZERO_CENTS, moneyOut: proceeds });
        continue;
      }
      if (moneyMoved === "") {
        fail("Answer the question about money movements above.");
        continue;
      }
      let moneyIn: EuroCents | null = ZERO_CENTS;
      let moneyOut: EuroCents | null = ZERO_CENTS;
      if (moneyMoved === "yes") {
        if (answer.moneyIn.trim() === "" && answer.moneyOut.trim() === "") {
          fail(MISSING_MOVED);
          continue;
        }
        moneyIn = optional(answer.moneyIn);
        moneyOut = moneyIn === null ? null : optional(answer.moneyOut);
      }
      if (moneyIn !== null && moneyOut !== null) {
        commands.push({ ...base, action: row.detected === "Reappeared" ? "Reopen" : "Keep", moneyIn, moneyOut });
      }
    }
  }
  return { commands, errors };
}
