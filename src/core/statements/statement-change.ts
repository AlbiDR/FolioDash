import { type IsoDate, formatDateLong, parseIsoDate } from "../values/iso-date";
import type { EuroCents } from "../values/money";
import type { FundCommand } from "./import-plan";
import { type Fund, type LedgerState, type Snapshot, validateLedger } from "../portfolio/ledger";
import { type FundChange, changeFunds } from "./amending/fund-change";
import { Refusal, carryMoney, nameIn, replay } from "./amending/replay";

export type { FundChange };

export type StatementChangeResult =
  { readonly ok: true; readonly state: LedgerState } | { readonly ok: false; readonly message: string };

/** The ledger as it stood before the statement at `index`, keeping the revision it was read from. */
export function historyBefore(state: LedgerState, index: number): LedgerState {
  const from = state.snapshots[index];
  if (from === undefined) return state;
  return {
    revision: state.revision,
    funds: state.funds.filter((fund) => fund.firstDate < from.date),
    snapshots: state.snapshots.slice(0, index),
  };
}

/** The changed history, or why the change does not fit it. */
function checked(change: () => LedgerState): StatementChangeResult {
  try {
    const state = change();
    const issue = validateLedger(state, "valuation-date")[0];
    return issue === undefined ? { ok: true, state } : { ok: false, message: issue.message };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
}

/**
 * Deletes the statement of `date`, or puts the last statement of `replacement` in its place, and recalculates every
 * later one. `replacement` must be a statement recorded on `historyBefore` of that date.
 *
 * Values are the bank's and never change. What changes is what follows from the statement before: net invested and each
 * fund's action. Money recorded in a deleted statement is counted in the next one, so net invested afterwards stays the
 * same. Anything the answers already given cannot express is refused, and nothing is guessed.
 */
export function changeStatement(
  state: LedgerState,
  date: IsoDate,
  replacement: LedgerState | null,
  revision: string,
): StatementChangeResult {
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  const removed = state.snapshots[index];
  if (removed === undefined) return { ok: false, message: "That statement is no longer saved." };
  const base = historyBefore(state, index);
  const added = replacement?.snapshots.at(-1);
  if (replacement !== null && (added === undefined || replacement.snapshots.length !== index + 1))
    return {
      ok: false,
      message: "The corrected statement was not reviewed against this history.",
    };

  // A fund the kept history does not hold is named as the correction names it.
  const kept = new Set(base.funds.map((fund) => fund.isin));
  const corrected = (replacement?.funds ?? []).filter((fund) => !kept.has(fund.isin));
  const known = new Map<string, Fund>([...state.funds, ...corrected].map((fund) => [fund.isin, fund]));
  const nameOf = (isin: string): string => known.get(isin)?.name ?? isin;
  const later = state.snapshots.slice(index + 1);
  const snapshots = [...base.snapshots, ...(added === undefined ? [] : [added])];

  try {
    for (const [position, original] of later.entries()) {
      const snapshot = position === 0 && replacement === null && index > 0 ? carryMoney(removed, original) : original;
      if (replacement !== null && position === 0) requireKept(removed, added, later, nameOf);
      snapshots.push(replay(snapshots.at(-1), snapshot, nameOf));
    }
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }

  // A fund starts at the first statement that lists it, which may have moved; one that no statement lists is gone.
  const before = new Set(base.funds.map((fund) => fund.isin));
  const after = [...known.values()].flatMap((fund) => {
    if (before.has(fund.isin)) return [];
    const first = snapshots.slice(base.snapshots.length).find((snapshot) => fund.isin in snapshot.holdings);
    return first === undefined ? [] : [{ ...fund, firstDate: first.date }];
  });
  const next: LedgerState = {
    revision,
    funds: [...base.funds, ...after],
    snapshots,
  };
  const issue = validateLedger(next, "valuation-date")[0];
  return issue === undefined
    ? { ok: true, state: next }
    : {
        ok: false,
        message: `The statements after it no longer fit. ${issue.message}`,
      };
}

/** One fund's figures on one saved statement, as they should have been recorded. */
export interface StatementCorrection {
  readonly isin: string;
  /** What the fund was worth. Left out to keep the saved value. */
  readonly value?: EuroCents;
  readonly moneyIn: EuroCents;
  readonly moneyOut: EuroCents;
  readonly comment: string;
  /**
   * What had been paid in by the first statement, less what had been taken out by then. For that statement only; left out
   * to keep the saved amount.
   */
  readonly openingNetInvested?: EuroCents;
}

/**
 * Corrects one saved statement as one change, or not at all: which funds it holds (see `FundChange`), then the figures
 * of any of its funds, and the date it is of. A date stays between the statements on either side, so no statement
 * changes place.
 */
export function amendStatements(
  state: LedgerState,
  date: IsoDate,
  corrections: readonly StatementCorrection[],
  revision: string,
  movedTo: IsoDate = date,
  changes: readonly FundChange[] = [],
): StatementChangeResult {
  if (corrections.length === 0 && changes.length === 0 && movedTo === date)
    return { ok: false, message: "There is nothing to correct." };
  const revised = { ...state, revision };
  let result: StatementChangeResult =
    changes.length === 0 ? { ok: true, state: revised } : checked(() => changeFunds(revised, date, changes));
  if (!result.ok) return result;
  for (const correction of corrections) {
    result = amendStatement(result.state, date, correction, revision);
    if (!result.ok) return result;
  }
  return movedTo === date ? result : redated(result.state, date, movedTo);
}

function redated(state: LedgerState, from: IsoDate, to: IsoDate): StatementChangeResult {
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === from);
  const saved = state.snapshots[index];
  if (saved === undefined) return { ok: false, message: "That statement is no longer saved." };
  if (parseIsoDate(to) !== to) return { ok: false, message: "Choose a full date." };
  const before = state.snapshots[index - 1]?.date;
  const after = state.snapshots[index + 1]?.date;
  if (before !== undefined && to <= before)
    return { ok: false, message: `Choose a date after ${formatDateLong(before)}, the statement before this one.` };
  if (after !== undefined && to >= after)
    return { ok: false, message: `Choose a date before ${formatDateLong(after)}, the statement after this one.` };
  return checked(() => ({
    ...state,
    // A fund starts at the first statement that lists it, which takes the new date with it.
    funds: state.funds.map((fund) => (fund.firstDate === from ? { ...fund, firstDate: to } : fund)),
    snapshots: state.snapshots.map((snapshot, at) => (at === index ? { ...snapshot, date: to } : snapshot)),
  }));
}

/**
 * Corrects one fund on the statement of `date`: its value, and the money put in or taken out, from which net invested
 * is recalculated on it and on every later one. What each statement records as bought or sold stays as it was. The
 * first statement holds opening balances, so there it is the value and the opening net invested that can be corrected.
 */
export function amendStatement(
  state: LedgerState,
  date: IsoDate,
  correction: StatementCorrection,
  revision: string,
): StatementChangeResult {
  const { isin, moneyIn, moneyOut, openingNetInvested } = correction;
  const comment = correction.comment.trim();
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  const saved = state.snapshots[index];
  const holding = saved?.holdings[isin];
  if (saved === undefined || holding === undefined)
    return { ok: false, message: saved ? "That fund is not on this statement." : "That statement is no longer saved." };
  const value = correction.value ?? holding.value;
  if (index === 0 && (moneyIn !== holding.moneyIn || moneyOut !== holding.moneyOut))
    return { ok: false, message: "The first statement holds opening balances, not money put in or taken out." };
  if (index !== 0 && openingNetInvested !== undefined)
    return { ok: false, message: "Only your first statement holds what had been paid in by then." };
  if (openingNetInvested !== undefined && !Number.isSafeInteger(openingNetInvested))
    return { ok: false, message: "What had been paid in by then is not an amount." };
  if (!Number.isSafeInteger(value) || value < 0) return { ok: false, message: "A value cannot be negative." };
  if (holding.status === "closed" && value !== 0) return { ok: false, message: "A sold fund has no value." };
  if ([moneyIn, moneyOut].some((amount) => !Number.isSafeInteger(amount) || amount < 0))
    return { ok: false, message: "Money in and out cannot be negative." };
  if (holding.action === "Closed" && moneyIn !== 0)
    return {
      ok: false,
      message: "A sold fund cannot take new money without being bought again.",
    };
  if (holding.action === "Closed" && moneyOut !== 0 && comment === "")
    return {
      ok: false,
      message: "Say what this money was: the fund was already sold.",
    };

  const opening =
    openingNetInvested === undefined ? {} : ({ netInvested: openingNetInvested, cashVerified: true } as const);
  const corrected =
    index === 0
      ? { ...holding, value, ...opening }
      : { ...holding, value, moneyIn, moneyOut, comment, cashVerified: true };
  const amended: Snapshot = {
    ...saved,
    fundsSubtotal: (saved.fundsSubtotal + value - holding.value) as EuroCents,
    holdings: { ...saved.holdings, [isin]: corrected },
  };
  return checked(() => {
    const snapshots = state.snapshots.slice(0, index);
    if (index === 0) snapshots.push(amended);
    for (const snapshot of [...(index === 0 ? [] : [amended]), ...state.snapshots.slice(index + 1)])
      snapshots.push(replay(snapshots.at(-1), snapshot, (of) => nameIn(state, of)));
    return { revision, funds: state.funds, snapshots };
  });
}

/** A fund the old statement listed and the correction leaves out cannot appear later without its purchase. */
function requireKept(
  removed: Snapshot,
  added: Snapshot | undefined,
  later: readonly Snapshot[],
  nameOf: (isin: string) => string,
): void {
  for (const isin of Object.keys(removed.holdings)) {
    if (added !== undefined && isin in added.holdings) continue;
    const listed = later.find((snapshot) => isin in snapshot.holdings);
    if (listed !== undefined)
      throw new Refusal(
        `The corrected statement leaves out ${nameOf(isin)}, which the statement of ${formatDateLong(listed.date)} ` +
          "still lists. Include it in the correction.",
      );
  }
}

/**
 * The decisions that now describe a recalculated statement, so checking it against its bank statement replays what is
 * saved. A preferred fund name given earlier is kept, and so are the ISIN the bank lists a fund under and what the person
 * changed by hand.
 */
export function decisionsFor(snapshot: Snapshot, earlier: readonly FundCommand[]): readonly FundCommand[] {
  const before = new Map(earlier.map((command) => [command.isin, command]));
  const held = Object.entries(snapshot.holdings).map(([isin, holding]): FundCommand => {
    const { name, listedAs, correctedValue, byHand } = before.get(isin) ?? {};
    // A fund that had been left out and is in the history again counts at what the history says.
    const back = byHand === "left-out";
    const corrected = back ? holding.value : correctedValue;
    return {
      isin,
      action: holding.action,
      moneyIn: holding.moneyIn,
      moneyOut: holding.moneyOut,
      comment: holding.comment,
      ...(holding.action === "Start" ? { openingNetInvested: holding.netInvested } : {}),
      ...(name === undefined ? {} : { name }),
      ...(listedAs === undefined ? {} : { listedAs }),
      ...(corrected === undefined ? {} : { correctedValue: corrected }),
      ...(byHand === undefined ? {} : { byHand: back ? "listed" : byHand }),
    };
  });
  return [...held, ...earlier.filter((each) => each.byHand === "left-out" && !(each.isin in snapshot.holdings))];
}
