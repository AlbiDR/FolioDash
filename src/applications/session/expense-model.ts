import type { IsoDate } from "../../core/values/iso-date";
import type { ExpenseAmounts, ExpenseDay } from "../../core/expenses/work-expenses";
import type { ExpenseConflict } from "../../core/expenses/expense-history";

export type { ExpenseConflict };

/**
 * What a save of the records came to. `saved` is said as soon as Google has shown the record back; the readable tab is a
 * copy that can be rebuilt, refreshed afterwards, and has its own state (`viewBehind` of the expense session).
 */
export type ExpenseSaveOutcome =
  | { readonly status: "saved"; readonly days: readonly ExpenseDay[] }
  | {
      readonly status: "conflict";
      readonly days: readonly ExpenseDay[];
      readonly conflicts?: readonly ExpenseConflict[];
      readonly message: string;
    }
  | { readonly status: "not-saved"; readonly message: string }
  | { readonly status: "unknown"; readonly message: string };

/**
 * Discarding a save whose outcome stayed unknown. It is released only after a fresh read shows Google does not hold it,
 * and its amounts come back so the person can save them again; anything else keeps it pending.
 */
export type ExpenseDiscardOutcome =
  | {
      readonly status: "discarded";
      readonly date: IsoDate;
      readonly amounts: ExpenseAmounts;
      readonly days: readonly ExpenseDay[];
    }
  | { readonly status: "kept"; readonly message: string };
