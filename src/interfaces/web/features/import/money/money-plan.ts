import { listedFunds, type StatementUnits } from "../../../../../core/portfolio/share-price";
import type { Fund, Holding, LedgerIssue, LedgerState, Snapshot } from "../../../../../core/portfolio/ledger";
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
import type { ReviewCategory } from "../../../../../applications/import/import-model";
import { type Answer, BLANK, build } from "../cash-answers";
import { unknownCategories } from "../steps/left-out-question";
import { type SameFund, TWO_FUNDS, sameFunds } from "../steps/same-fund";
import { type MoneyDraft, type MoneyEntry, fundKey } from "./money-draft";
import { type FoundMoney, foundMoney, offeredAnswer, sharesUnder } from "./found-money";
import { type Movement, entryGroups, movedOn, namedAhead, offeredNext, remaining } from "./saved-next";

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
  /** A saved statement that now follows one being added: what was recorded in it counts from there (FD-041). */
  | "saved"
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
  /** It is saved already. Its values stay; only what moved since the statement before it is said again. */
  readonly saved: boolean;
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
  /** Every day of the history once these are in, which is what "nothing else moved" is said for. */
  readonly days: string;
  /** The money that is left out, which is what leaving it out is agreed for. */
  readonly leftOut: string;
  /** How many answers are still missing or unreadable. */
  readonly missing: number;
}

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
  const plan = walk(base, saved, entries, draft);
  const holds = (key: string): boolean => {
    const said = draft.moved[key];
    return plan.stretches.some((item) => item.key === key && item.from === said?.from && item.to === said.to);
  };
  const moved = Object.fromEntries(Object.entries(draft.moved).filter(([key]) => holds(key)));
  return Object.keys(moved).length === Object.keys(draft.moved).length
    ? plan
    : walk(base, saved, entries, { ...draft, moved });
}

function walk(
  base: LedgerState,
  saved: readonly StatementUnits[],
  entries: readonly MoneyEntry[],
  draft: MoneyDraft,
): MoneyPlan {
  const same = new Map<string, SameFund>();
  const statements: StatementMoney[] = [];
  const crossed: { date: IsoDate; issue: LedgerIssue }[] = [];
  const stretches: UncountedStretch[] = [];
  let sameWaits = false;
  let needsNothingElse = false;
  /** Funds that were bought and sold again before a saved statement, which therefore never listed them. */
  const soldBefore = new Map<string, { readonly fund: Fund; readonly holding: Holding }>();

  for (const group of entryGroups(base, entries)) {
    if (sameWaits) break;
    const last = group.base.snapshots.at(-1);
    const gone = [...soldBefore].filter(([isin]) => last !== undefined && last.holdings[isin] === undefined);
    // Only the funds and the latest statement decide what the next one has to answer, so a long history costs nothing here.
    let ledger: LedgerState = {
      ...group.base,
      funds: [...group.base.funds, ...gone.map(([, { fund }]) => fund)],
      snapshots:
        last === undefined
          ? []
          : [
              {
                ...last,
                holdings: {
                  ...last.holdings,
                  ...Object.fromEntries(gone.map(([key, { holding }]) => [key, holding])),
                },
              },
            ],
    };
    let invested = new Map<string, EuroCents | null>(
      Object.entries(ledger.snapshots[0]?.holdings ?? {}).map(([isin, holding]) => [isin, holding.netInvested]),
    );
    let previous: ListedShares | undefined = saved.find((statement) => statement.date === last?.date);
    /** The last count each fund was listed with, however long ago. */
    let counted: ListedShares = previous ?? { units: {} };
    let listed = listedFunds(saved);
    let open = false;
    /** What the statements being added in this group record so far, by fund. */
    let recorded = new Map<string, Movement>();
    const ahead = namedAhead(group, listed, draft.same);
    for (const fund of ahead.asked) same.set(fund.isin, fund);
    if (ahead.asked.some((fund) => fund.answer === "")) {
      sameWaits = true;
      break;
    }

    for (const { id, date, statement } of [...group.entries, ...(group.next === null ? [] : [group.next.entry])]) {
      const after = group.next?.entry.id === id ? group.next.snapshot : null;
      const early = Object.entries(ahead.joined).flatMap(([listedAs, isin]) =>
        after === null && statement.funds.some((fund) => fund.isin === listedAs) ? [{ isin, listedAs }] : [],
      );
      const compared = sameFunds(ledger, underKnownFunds(statement, early), after === null ? listed : {}, draft.same);
      // A saved statement keeps its own funds: there a fund typed by name takes the ISIN instead.
      const asked = after === null ? compared.asked : askedOfSaved(compared.asked, after);
      const joined = after === null ? [...early, ...compared.joined] : [];
      for (const fund of asked) same.set(fund.isin, fund);
      if (asked.some((fund) => fund.answer === "")) {
        sameWaits = true;
        break;
      }
      const known = underKnownFunds(statement, joined);
      if (after === null) crossed.push(...crossedFunds(ledger, known).map((issue) => ({ date, issue })));
      const now = after === null ? sharesUnder(statement.shares, joined) : saved.find((item) => item.date === date);
      const since = ledger.snapshots.at(-1)?.date ?? null;
      const looked = planImport(ledger, known).map((row) => {
        const key = fundKey(id, row.isin, since);
        const found = foundMoney(row, previous, now);
        const closing = row.detected === "Held" && row.value === 0 && draft.answers[key]?.zero === "close";
        return {
          row,
          key,
          found,
          closing,
          uncounted: after === null && found.move?.kind === "unknown" && !closing,
        };
      });

      needsNothingElse ||=
        after === null && looked.some(({ found }) => found.move !== null && found.move.kind !== "unknown");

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
          answer: draft.moved[key]?.said ?? "",
          seen: [...(stretch?.seen ?? []), ...seen],
        });
      }
      open = uncounted.length > 0;
      const stretch = open ? stretches.at(-1) : undefined;

      const answers: Record<string, Answer> = {};
      const before = invested;
      const asks = looked.map(({ row, key, found, closing, uncounted: unsaid }) => {
        if (after !== null) {
          const holding = after.holdings[row.isin];
          const put = before.has(row.isin) ? (before.get(row.isin) ?? null) : ZERO_CENTS;
          const rest = remaining(holding, last === undefined, put, recorded.get(row.isin));
          const given: Answer = {
            ...BLANK,
            ...offeredNext(row, holding, rest),
            ...draft.answers[key],
          };
          const nothing = rest !== null && rest.moneyIn === 0 && rest.moneyOut === 0;
          const counts = found.move?.kind === "more" || found.move?.kind === "fewer";
          // While an amount before it is missing, nothing can be said about this one, and that amount is asked already.
          const waits = holding !== undefined && rest === null;
          const shown =
            !waits && row.detected !== "Closed" && (asksMore(row) || !nothing || counts || key in draft.answers);
          const both = shown && !closing && (row.detected === "Held" || row.detected === "Reappeared");
          answers[row.isin] =
            row.detected !== "Held" || closing || both ? given : { ...given, moneyIn: "0", moneyOut: "0" };
          const place: FundPlace = shown ? "saved" : "none";
          return {
            row,
            key,
            found,
            place,
            single: false,
            both,
            given,
            empty: false,
            elsewhere: false,
            waits,
          };
        }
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
          ? {
              ...found,
              move: stretch?.seen.find((item) => item.key === key)?.move ?? found.move,
            }
          : found;
        const given: Answer = {
          ...BLANK,
          ...offeredAnswer(row, over),
          ...draft.answers[key],
        };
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
        return {
          row,
          key,
          found: over,
          place,
          single: !more && !both,
          both,
          given,
          empty,
          elsewhere,
          waits: false,
        };
      });

      const built = build(
        looked.map(({ row }) => row),
        answers,
        "yes",
      );
      const errors: Record<string, string> = { ...built.errors };
      const waiting = new Set(asks.filter(({ waits }) => waits).map(({ row }) => row.isin));
      for (const { row, empty, found } of asks)
        if (empty)
          errors[row.isin] =
            found.move?.kind === "more"
              ? "Enter the money you added. Enter 0 if no money was added."
              : "Enter the money you received. Enter 0 if it was nothing.";
      const commands = built.commands
        .filter((command) => errors[command.isin] === undefined && !waiting.has(command.isin))
        .map((command) => {
          const listedAs = joined.find((fund) => fund.isin === command.isin)?.listedAs;
          return listedAs === undefined ? command : { ...command, listedAs };
        });
      statements.push({
        entry: { id, date, statement },
        saved: after !== null,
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
          error: waiting.has(row.isin) ? undefined : errors[row.isin],
          listedAs: joined.find((fund) => fund.isin === row.isin)?.listedAs,
          before: before.get(row.isin) ?? null,
          elsewhere,
        })),
      });

      // The history as this statement leaves it. A fund that is gone counts as sold: until the person says so, nothing goes on.
      const decided = new Map(commands.map((command) => [command.isin, command]));
      recorded = new Map(looked.map(({ row }) => [row.isin, movedOn(recorded.get(row.isin), decided.get(row.isin))]));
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
        ...Object.fromEntries(
          joined.flatMap(({ isin, listedAs }) => (listedAs === undefined ? [] : [[listedAs, isin]])),
        ),
      };
      counted = countedAfter(counted, now);
      previous = now;
      if (after !== null)
        for (const fund of ledger.funds) {
          const holding = holdings[fund.isin];
          if (after.holdings[fund.isin] === undefined && holding !== undefined)
            soldBefore.set(fund.isin, { fund, holding });
        }
    }
  }

  const funds = statements.flatMap((statement) => statement.funds);
  const unknown = withoutRule(entries);
  const days = [...new Set([...base.snapshots, ...entries].map(({ date }) => date))].toSorted().join();
  const leftOut = unknown.map(({ label, subtotal }) => `${label} ${String(subtotal)}`).join();
  const missing =
    funds.filter((fund) => fund.error !== undefined).length +
    stretches.filter((stretch) => stretch.answer === "").length +
    (needsNothingElse && draft.nothingElse !== days ? 1 : 0) +
    (unknown.length > 0 && draft.leaveOut !== leftOut ? 1 : 0) +
    [...same.values()].filter((fund) => fund.answer === "").length;
  return {
    statements,
    stretches,
    same: [...same.values()],
    sameWaits,
    unknown,
    crossed,
    quiet: statements.filter(
      ({ since, saved: already, funds: all }) =>
        since !== null &&
        !already &&
        all.every(({ row, found }) => row.detected === "Closed" || found.move?.kind === "same"),
    ).length,
    needsNothingElse,
    days,
    leftOut,
    missing,
  };
}

/** The funds typed by name before a saved statement that it may hold under an ISIN. Those it lists itself are known. */
function askedOfSaved(asked: readonly SameFund[], after: Snapshot): readonly SameFund[] {
  return asked.flatMap((fund) =>
    fund.isin in after.holdings
      ? []
      : [
          {
            ...fund,
            answer: fund.answer === TWO_FUNDS ? TWO_FUNDS : "",
            typed: true,
          },
        ],
  );
}

/** The last count and cost of every fund, once this statement is read. A count without its cost forgets the older cost. */
function countedAfter(counted: ListedShares, now: ListedShares | undefined): ListedShares {
  if (now === undefined) return counted;
  const costs = Object.entries(counted.costs ?? {}).filter(([isin]) => now.units[isin] === undefined);
  return { units: { ...counted.units, ...now.units }, costs: { ...Object.fromEntries(costs), ...now.costs } };
}

/** The money no statement's reader has a rule for, with the day it is from where there are several. */
function withoutRule(entries: readonly MoneyEntry[]): readonly ReviewCategory[] {
  return entries.flatMap(({ date, statement }) =>
    unknownCategories(statement.categories).map((category) => ({
      ...category,
      label: entries.length === 1 ? category.label : `${category.label}, ${formatDateLong(date)}`,
    })),
  );
}
