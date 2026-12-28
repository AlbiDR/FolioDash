import { listedFunds, type StatementUnits } from "../../../../../core/portfolio/share-price";
import type { Holding, LedgerIssue, LedgerState } from "../../../../../core/portfolio/ledger";
import { crossedFunds } from "../../../../../core/statements/crossed-funds";
import {
  type FundCommand,
  type PlanRow,
  planImport,
  underKnownFunds,
} from "../../../../../core/statements/import-plan";
import { type ListedShares, type ShareMove, shareMove } from "../../../../../core/statements/share-moves";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../../../../../core/values/money";
import type { ReviewCategory, ReviewStatement } from "../../../../../applications/import/import-model";
import { type Answer, BLANK, build } from "../cash-answers";
import { unknownCategories } from "../steps/left-out-question";
import { type SameFund, sameFunds } from "../steps/same-fund";
import { type FoundMoney, foundMoney, offeredAnswer, sharesUnder } from "./found-money";

/** One statement of the files, with the day it is from. */
export interface MoneyEntry {
  readonly id: string;
  readonly date: IsoDate;
  readonly statement: ReviewStatement;
}

/** Everything the person said on the money page. Kept while they look at another step. */
export interface MoneyDraft {
  /** What was typed, by `fundKey`. A field nobody touched is not here, so it shows what the files offer. */
  readonly answers: Readonly<Record<string, Partial<Answer>>>;
  /** Whether money moved over a stretch without share counts, by the id of its first statement. */
  readonly moved: Readonly<Record<string, "yes" | "no">>;
  /** The funds and statements the person said money moved for although the files show nothing, by `fundKey`. */
  readonly elsewhere: readonly string[];
  readonly nothingElse: boolean;
  readonly leaveOut: boolean;
  /** For a fund typed by name: the ISIN the bank file lists it under, or that it is another fund. */
  readonly same: Readonly<Record<string, string>>;
}

export const EMPTY_DRAFT: MoneyDraft = {
  answers: {},
  moved: {},
  elsewhere: [],
  nothingElse: false,
  leaveOut: false,
  same: {},
};

/** Where the page asks about one fund on one statement. */
export type FundPlace =
  /** The first statement: what was put in until then. */
  | "start"
  /** The files show that something changed. */
  | "change"
  /** The files do not say, and the person answered that money moved. */
  | "stretch"
  /** The person said that money moved here, though the files do not show it. */
  | "elsewhere"
  /** Nothing of its own: its count is the same, or its stretch is asked about as a whole. */
  | "none";

export interface FundMoney {
  readonly key: string;
  readonly row: PlanRow;
  readonly found: FoundMoney;
  readonly place: FundPlace;
  /** One amount settles it. Any other fund that is asked about needs its whole card. */
  readonly single: boolean;
  /** Both amounts are asked: money added and money received. */
  readonly both: boolean;
  readonly answer: Answer;
  readonly error: string | undefined;
  readonly listedAs: string | undefined;
  /** What was put in before this statement; null while an earlier answer is missing. */
  readonly before: EuroCents | null;
  /** The person said that money moved here, though the files do not show it. */
  readonly elsewhere: boolean;
}

export interface StatementMoney {
  readonly entry: MoneyEntry;
  /** The statement before it; null on the very first. */
  readonly since: IsoDate | null;
  readonly funds: readonly FundMoney[];
  readonly commands: readonly FundCommand[];
}

/** Statements in a row whose files do not say whether money moved, asked about once. */
export interface UncountedStretch {
  readonly key: string;
  readonly from: IsoDate;
  readonly to: IsoDate;
  /** How many of them list a fund without its shares. None when only the statement before them does. */
  readonly without: number;
  readonly answer: "yes" | "no" | "";
  /** The share counts before and after the stretch, where both are known and differ. */
  readonly seen: readonly { readonly key: string; readonly name: string; readonly move: ShareMove }[];
}

export interface MoneyPlan {
  readonly statements: readonly StatementMoney[];
  readonly stretches: readonly UncountedStretch[];
  /** The funds typed by name that the files may list under an ISIN. While one waits, no money is asked about. */
  readonly same: readonly SameFund[];
  readonly sameWaits: boolean;
  readonly unknown: readonly ReviewCategory[];
  /** Funds listed under each other's ISIN. No answer can settle it. */
  readonly crossed: readonly { readonly date: IsoDate; readonly issue: LedgerIssue }[];
  /** Later statements where every share count is the same. */
  readonly quiet: number;
  /** The share counts say that nothing else moved, and the person has to say so too: a payout does not show in them. */
  readonly needsNothingElse: boolean;
  /** How many answers are still missing or unreadable. */
  readonly missing: number;
}

export const fundKey = (entryId: string, isin: string): string => `${entryId}|${isin}`;

/** The money put in once a decision is recorded; null while it, or one before it, is missing. */
function investedAfter(before: EuroCents | null, command: FundCommand | undefined): EuroCents | null {
  if (command === undefined) return null;
  if (command.openingNetInvested !== undefined) return command.openingNetInvested;
  const added = before === null ? null : addCents(before, command.moneyIn);
  return added === null ? null : subtractCents(added, command.moneyOut);
}

const REOPENED_BEFORE: readonly PlanRow["detected"][] = ["Missing", "Reappeared"];

/** Whether a fund has questions beyond an amount: new, gone, held again, or listed at zero. */
const asksMore = (row: PlanRow): boolean =>
  row.detected === "New" || REOPENED_BEFORE.includes(row.detected) || (row.detected === "Held" && row.value === 0);

/**
 * The money of a whole history on one page (FD-040): what the files say about each fund on each statement, what the person
 * still has to say, and the decisions the two make together. It walks the statements in date order from the saved history
 * and writes nothing.
 */
export function planMoney(
  base: LedgerState,
  saved: readonly StatementUnits[],
  entries: readonly MoneyEntry[],
  draft: MoneyDraft,
): MoneyPlan {
  const last = base.snapshots.at(-1);
  // Only the funds and the latest statement decide what the next one has to answer, so a long history costs nothing here.
  let ledger: LedgerState = { ...base, snapshots: last === undefined ? [] : [last] };
  let invested = new Map<string, EuroCents | null>(
    Object.entries(last?.holdings ?? {}).map(([isin, holding]) => [isin, holding.netInvested]),
  );
  let previous: ListedShares | undefined = saved.find((statement) => statement.date === last?.date);
  /** The last count each fund was listed with, however long ago. */
  let counted: ListedShares = previous ?? { units: {} };
  let listed = listedFunds(saved);
  const same = new Map<string, SameFund>();
  const statements: StatementMoney[] = [];
  const crossed: { date: IsoDate; issue: LedgerIssue }[] = [];
  const stretches: UncountedStretch[] = [];
  let open = false;
  let sameWaits = false;
  let needsNothingElse = false;

  for (const { id, date, statement } of entries) {
    const { asked, joined } = sameFunds(ledger, statement, listed, draft.same);
    for (const fund of asked) same.set(fund.isin, fund);
    if (asked.some((fund) => fund.answer === "")) {
      sameWaits = true;
      break;
    }
    const known = underKnownFunds(statement, joined);
    crossed.push(...crossedFunds(ledger, known).map((issue) => ({ date, issue })));
    const now = sharesUnder(statement.shares, joined);
    const since = ledger.snapshots.at(-1)?.date ?? null;
    const looked = planImport(ledger, known).map((row) => {
      const key = fundKey(id, row.isin);
      const found = foundMoney(row, previous, now);
      const closing = row.detected === "Held" && row.value === 0 && draft.answers[key]?.zero === "close";
      return { row, key, found, closing, uncounted: found.move?.kind === "unknown" && !closing };
    });

    needsNothingElse ||= looked.some(({ found }) => found.move !== null && found.move.kind !== "unknown");

    // One question covers statements in a row that do not say.
    const uncounted = looked.filter((fund) => fund.uncounted);
    if (uncounted.length > 0 && since !== null) {
      const stretch = open ? stretches.pop() : undefined;
      const key = stretch?.key ?? id;
      const without = uncounted.some(({ row }) => now?.units[row.isin] === undefined) ? 1 : 0;
      const seen = uncounted.flatMap(({ row, key: fund }) => {
        const move = shareMove(counted, now, row.isin, row.value);
        return move.kind === "more" || move.kind === "fewer" ? [{ key: fund, name: row.name, move }] : [];
      });
      stretches.push({
        key,
        from: stretch?.from ?? since,
        to: date,
        without: (stretch?.without ?? 0) + without,
        answer: draft.moved[key] ?? "",
        seen: [...(stretch?.seen ?? []), ...seen],
      });
    }
    open = uncounted.length > 0;
    const stretch = open ? stretches.at(-1) : undefined;

    const answers: Record<string, Answer> = {};
    const asks = looked.map(({ row, key, found, closing, uncounted: unsaid }) => {
      const elsewhere = draft.elsewhere.includes(key);
      const kind = found.move?.kind;
      const more = asksMore(row);
      const changed = !closing && (kind === "more" || kind === "fewer");
      const moved = elsewhere || (unsaid && stretch?.answer === "yes") || (more && changed);
      const both = !closing && (row.detected === "Reappeared" || (row.detected === "Held" && moved));
      const place: FundPlace =
        row.detected === "Opening"
          ? "start"
          : more || changed
            ? "change"
            : elsewhere
              ? "elsewhere"
              : both
                ? "stretch"
                : "none";
      const over = unsaid
        ? { ...found, move: stretch?.seen.find((item) => item.key === key)?.move ?? found.move }
        : found;
      const given: Answer = { ...BLANK, ...offeredAnswer(row, over), ...draft.answers[key] };
      // Money moved is asked only where something says that it did. Everywhere else its answer is the one given for all.
      const settled =
        row.detected !== "Held" || closing || both
          ? given
          : kind === "more"
            ? { ...given, moneyOut: "0" }
            : kind === "fewer"
              ? { ...given, moneyIn: "0" }
              : { ...given, moneyIn: "0", moneyOut: "0" };
      answers[row.isin] = settled;
      const empty = !both && changed && (kind === "more" ? given.moneyIn : given.moneyOut).trim() === "";
      return { row, key, found: over, place, single: !more && !both, both, given, empty, elsewhere };
    });

    const built = build(
      looked.map(({ row }) => row),
      answers,
      "yes",
    );
    const errors: Record<string, string> = { ...built.errors };
    for (const { row, empty, found } of asks)
      if (empty)
        errors[row.isin] =
          found.move?.kind === "more"
            ? "Enter the money you added. Enter 0 if no money was added."
            : "Enter the money you received. Enter 0 if it was nothing.";
    const commands = built.commands
      .filter((command) => errors[command.isin] === undefined)
      .map((command) => {
        const listedAs = joined.find((fund) => fund.isin === command.isin)?.listedAs;
        return listedAs === undefined ? command : { ...command, listedAs };
      });
    const before = invested;
    statements.push({
      entry: { id, date, statement },
      since,
      commands,
      funds: asks.map(({ row, key, found, place, single, both, given, elsewhere }) => ({
        key,
        row,
        found,
        place,
        single,
        both,
        answer: given,
        error: errors[row.isin],
        listedAs: joined.find((fund) => fund.isin === row.isin)?.listedAs,
        before: before.get(row.isin) ?? null,
        elsewhere,
      })),
    });

    // The history as this statement leaves it. A fund that is gone counts as sold: until the person says so, nothing goes on.
    const decided = new Map(commands.map((command) => [command.isin, command]));
    invested = new Map(
      looked.map(({ row }) => [row.isin, investedAfter(before.get(row.isin) ?? null, decided.get(row.isin))]),
    );
    const holdings = Object.fromEntries(
      looked.map(({ row, closing }): [string, Holding] => [
        row.isin,
        {
          value: row.value,
          netInvested: invested.get(row.isin) ?? ZERO_CENTS,
          moneyIn: ZERO_CENTS,
          moneyOut: ZERO_CENTS,
          action: "Keep",
          cashVerified: true,
          comment: "",
          status: closing || row.detected === "Missing" || row.detected === "Closed" ? "closed" : "active",
        },
      ]),
    );
    const first = looked.filter(({ row }) => row.detected === "Opening" || row.detected === "New");
    ledger = {
      ...ledger,
      funds: [
        ...ledger.funds,
        ...first.map(({ row }) => ({
          isin: row.isin,
          name: answers[row.isin]?.name.trim() || row.name,
          fullName: row.name,
          firstDate: date,
        })),
      ],
      snapshots: [{ date, fundsSubtotal: statement.fundsSubtotal, holdings }],
    };
    listed = {
      ...listed,
      ...Object.fromEntries(joined.flatMap(({ isin, listedAs }) => (listedAs === undefined ? [] : [[listedAs, isin]]))),
    };
    counted = countedAfter(counted, now);
    previous = now;
  }

  const funds = statements.flatMap((statement) => statement.funds);
  const unknown = leftOut(entries);
  const missing =
    funds.filter((fund) => fund.error !== undefined).length +
    stretches.filter((stretch) => stretch.answer === "").length +
    (needsNothingElse && !draft.nothingElse ? 1 : 0) +
    (unknown.length > 0 && !draft.leaveOut ? 1 : 0) +
    [...same.values()].filter((fund) => fund.answer === "").length;
  return {
    statements,
    stretches,
    same: [...same.values()],
    sameWaits,
    unknown,
    crossed,
    quiet: statements.filter(
      ({ since, funds: all }) =>
        since !== null && all.every(({ row, found }) => row.detected === "Closed" || found.move?.kind === "same"),
    ).length,
    needsNothingElse,
    missing,
  };
}

/** The last count and cost of every fund, once this statement is read. A count without its cost forgets the older cost. */
function countedAfter(counted: ListedShares, now: ListedShares | undefined): ListedShares {
  if (now === undefined) return counted;
  const costs = Object.entries(counted.costs ?? {}).filter(([isin]) => now.units[isin] === undefined);
  return { units: { ...counted.units, ...now.units }, costs: { ...Object.fromEntries(costs), ...now.costs } };
}

/** The money no statement's reader has a rule for, with the day it is from where there are several. */
function leftOut(entries: readonly MoneyEntry[]): readonly ReviewCategory[] {
  return entries.flatMap(({ date, statement }) =>
    unknownCategories(statement.categories).map((category) => ({
      ...category,
      label: entries.length === 1 ? category.label : `${category.label}, ${formatDateLong(date)}`,
    })),
  );
}
