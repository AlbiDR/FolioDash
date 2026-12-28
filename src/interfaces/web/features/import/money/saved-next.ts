import type { Holding, LedgerState, Snapshot } from "../../../../../core/portfolio/ledger";
import { savedStatement } from "../../../../../core/statements/insertion";
import type { FundCommand, PlanRow } from "../../../../../core/statements/import-plan";
import { historyBefore } from "../../../../../core/statements/statement-change";
import { shownIsin } from "../../../../../core/values/isin";
import { type EuroCents, ZERO_CENTS, subtractCents, toEuroCents } from "../../../../../core/values/money";
import type { Answer } from "../cash-answers";
import { typedAmount } from "../../../presentation/figures/italian-decimal";
import type { SameFund } from "../steps/same-fund";
import { TWO_FUNDS } from "../steps/same-fund";
import type { MoneyEntry } from "./money-draft";

/** Statements being added between the same two saved ones, or before the first, or after the last. */
export interface EntryGroup {
  /** The saved history before them. */
  readonly base: LedgerState;
  readonly entries: readonly MoneyEntry[];
  /** The saved statement right after them, which counts from the last of them once they are in. */
  readonly next: {
    readonly entry: MoneyEntry;
    readonly snapshot: Snapshot;
  } | null;
}

export function entryGroups(ledger: LedgerState, entries: readonly MoneyEntry[]): readonly EntryGroup[] {
  const groups = new Map<number, MoneyEntry[]>();
  for (const entry of entries) {
    const index = ledger.snapshots.findIndex((snapshot) => snapshot.date > entry.date);
    const place = index < 0 ? ledger.snapshots.length : index;
    groups.set(place, [...(groups.get(place) ?? []), entry]);
  }
  return [...groups].map(([place, group]) => {
    const snapshot = ledger.snapshots[place];
    return {
      base: historyBefore(ledger, place),
      entries: group,
      next:
        snapshot === undefined
          ? null
          : {
              snapshot,
              entry: {
                id: `saved-${snapshot.date}`,
                date: snapshot.date,
                statement: {
                  ...savedStatement(ledger.funds, snapshot),
                  categories: [],
                  total: null,
                  adjustments: [],
                },
              },
            },
    };
  });
}

/** Money in and out of one fund; null while an answer it depends on is missing. */
export type Movement = {
  readonly moneyIn: EuroCents;
  readonly moneyOut: EuroCents;
} | null;

/** What the statements being added record for a fund, on top of what those before them do. */
export function movedOn(before: Movement | undefined, command: FundCommand | undefined): Movement {
  if (before === null || command === undefined) return null;
  const moneyIn = toEuroCents((before?.moneyIn ?? 0) + command.moneyIn);
  const moneyOut = toEuroCents((before?.moneyOut ?? 0) + command.moneyOut);
  return moneyIn === null || moneyOut === null ? null : { moneyIn, moneyOut };
}

/**
 * What is left of a saved statement's movement once part of its time has statements of its own, so that the money put in
 * by then stays what was saved. It is offered and never kept unseen where it is not nothing.
 */
export function remaining(
  holding: Holding | undefined,
  /** It was the first statement, whose money was a balance and not a movement. */
  opening: boolean,
  before: EuroCents | null,
  moved: Movement | undefined,
): Movement {
  if (holding === undefined || before === null || moved === null) return null;
  if (!opening) {
    const moneyIn = toEuroCents(holding.moneyIn - (moved?.moneyIn ?? 0));
    const moneyOut = toEuroCents(holding.moneyOut - (moved?.moneyOut ?? 0));
    if (moneyIn !== null && moneyOut !== null && moneyIn >= 0 && moneyOut >= 0) return { moneyIn, moneyOut };
  }
  const net = toEuroCents(holding.netInvested - before);
  if (net === null) return null;
  return net >= 0
    ? { moneyIn: net, moneyOut: ZERO_CENTS }
    : { moneyIn: ZERO_CENTS, moneyOut: subtractCents(ZERO_CENTS, net) ?? ZERO_CENTS };
}

/** The answers a saved statement already holds, as they stand after what is being added. */
export function offeredNext(row: PlanRow, holding: Holding | undefined, rest: Movement): Partial<Answer> {
  if (holding === undefined || rest === null) return {};
  const moneyIn = typedAmount(rest.moneyIn);
  const moneyOut = typedAmount(rest.moneyOut);
  switch (row.detected) {
    case "New":
      return rest.moneyOut > 0 ? {} : { moneyIn };
    case "Missing":
      return holding.status === "closed" ? { sold: "yes", moneyOut } : {};
    case "Reappeared":
      return { reopen: true, moneyIn, moneyOut };
    default:
      return { moneyIn, moneyOut };
  }
}

/**
 * The funds the next saved statement knows only by name, which the files being added before it may list under an ISIN.
 * `listed` is what saved statements already said about that; the rest is asked before any money.
 */
export function namedAhead(
  { base, entries, next }: EntryGroup,
  listed: Readonly<Record<string, string>>,
  answers: Readonly<Record<string, string>>,
): {
  readonly asked: readonly SameFund[];
  readonly joined: Readonly<Record<string, string>>;
} {
  const held = base.snapshots.at(-1)?.holdings ?? {};
  const after = next?.snapshot.holdings ?? {};
  const named = (next?.entry.statement.funds ?? []).filter(
    (fund) => shownIsin(fund.isin) === null && held[fund.isin] === undefined,
  );
  const known = Object.fromEntries(
    Object.entries(listed).filter(([, isin]) => named.some((fund) => fund.isin === isin)),
  );
  const last = entries.at(-1)?.statement.funds ?? [];
  const free = last.filter(
    ({ isin }) =>
      shownIsin(isin) !== null && held[isin] === undefined && after[isin] === undefined && known[isin] === undefined,
  );
  const open = named.filter(
    ({ isin }) => !Object.values(known).includes(isin) && !last.some((fund) => fund.isin === isin),
  );
  const asked = open.map((fund): SameFund => {
    const taken = open.filter((other) => other.isin !== fund.isin).map((other) => answers[other.isin]);
    const candidates = free.filter(({ isin }) => !taken.includes(isin));
    const answer = answers[fund.isin] ?? "";
    return {
      isin: fund.isin,
      name: fund.name,
      lastValue: fund.marketValue,
      candidates,
      answer: answer === TWO_FUNDS || candidates.some(({ isin }) => isin === answer) ? answer : "",
    };
  });
  return {
    asked: asked.filter((fund) => fund.candidates.length > 0),
    joined: {
      ...known,
      ...Object.fromEntries(
        asked.flatMap(({ isin, answer }) => (answer === "" || answer === TWO_FUNDS ? [] : [[answer, isin]])),
      ),
    },
  };
}
