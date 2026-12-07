// Synthetic ledger inputs that unit tests and browser fixtures build by hand: dates, amounts, ISINs, statements and fund commands.
import type { FundCommand, StatementInput } from "../../src/core/statements/import-plan";
import { type IsoDate, parseIsoDate } from "../../src/core/values/iso-date";
import { parseIsin } from "../../src/core/values/isin";
import { type EuroCents, ZERO_CENTS, toEuroCents } from "../../src/core/values/money";

/** A calendar date from `YYYY-MM-DD` text. */
export function date(text: string): IsoDate {
  const parsed = parseIsoDate(text);
  if (parsed === null) throw new Error(`Invalid synthetic date: ${text}`);
  return parsed;
}

/** An amount in euros, rounded to the cent. */
export function euros(value: number): EuroCents {
  const cents = toEuroCents(Math.round(value * 100));
  if (cents === null) throw new Error(`Invalid synthetic amount: ${String(value)}`);
  return cents;
}

/** A valid `XS` ISIN built from up to nine characters of `code`, with the check digit that makes it valid. */
export function syntheticIsin(code: string): string {
  for (let digit = 0; digit < 10; digit++) {
    const candidate = parseIsin(`XS${code.padEnd(9, "0")}${String(digit)}`);
    if (candidate !== null) return candidate;
  }
  throw new Error(`No check digit makes a synthetic ISIN from ${code}.`);
}

/** A fund command with no money moved and no comment unless `extra` says otherwise. */
export function command(isin: string, action: FundCommand["action"], extra: Partial<FundCommand> = {}): FundCommand {
  return { isin, action, moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, comment: "", ...extra };
}

/** A statement listing each `[isin, euros]` fund, named `<prefix> <ISIN characters 3 to 7>`, with their exact subtotal. */
export function fundStatement(funds: readonly (readonly [string, number])[], prefix = "Fund"): StatementInput {
  const listed = funds.map(([isin, value]) => ({
    isin,
    name: `${prefix} ${isin.slice(2, 7)}`,
    marketValue: euros(value),
  }));
  const subtotal = toEuroCents(listed.reduce((sum, fund) => sum + fund.marketValue, 0));
  if (subtotal === null) throw new Error("The synthetic subtotal is outside the supported range.");
  return { funds: listed, fundsSubtotal: subtotal };
}
