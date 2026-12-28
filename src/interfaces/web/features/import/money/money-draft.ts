import type { IsoDate } from "../../../../../core/values/iso-date";
import type { ReviewStatement } from "../../../../../applications/import/import-model";
import type { Answer } from "../cash-answers";

/** One statement that is being added, with the day it is from. */
export interface MoneyEntry {
  readonly id: string;
  readonly date: IsoDate;
  readonly statement: ReviewStatement;
}

/** An answer about a stretch, with the days it was given for. It says nothing about any others. */
export interface SaidMoved {
  readonly said: "yes" | "no";
  readonly from: IsoDate;
  readonly to: IsoDate;
}

/**
 * Everything the person said on the money page. It is kept while they change the list, so each answer holds what it was
 * given for: one about days that are now divided otherwise is asked again, and never taken for another.
 */
export interface MoneyDraft {
  /** What was typed, by `fundKey`. A field nobody touched is not here, so it shows what the files offer. */
  readonly answers: Readonly<Record<string, Partial<Answer>>>;
  /** Whether money moved over a stretch without share counts, by the id of its first statement. */
  readonly moved: Readonly<Record<string, SaidMoved>>;
  /** The funds and statements the person said money moved for although the files show nothing, by `fundKey`. */
  readonly elsewhere: readonly string[];
  /** The statements it was said for, as `MoneyPlan.days` gives them. Empty while it was not said. */
  readonly nothingElse: string;
  /** The money it was said for, as `MoneyPlan.leftOut` gives it. Empty while it was not said. */
  readonly leaveOut: string;
  /** For a fund typed by name: the ISIN the bank file lists it under, or that it is another fund. */
  readonly same: Readonly<Record<string, string>>;
}

export const EMPTY_DRAFT: MoneyDraft = {
  answers: {},
  moved: {},
  elsewhere: [],
  nothingElse: "",
  leaveOut: "",
  same: {},
};

/** One fund on one statement, counted from the statement before it. */
export const fundKey = (entryId: string, isin: string, since: IsoDate | null = null): string =>
  `${entryId}|${isin}|${since ?? ""}`;
