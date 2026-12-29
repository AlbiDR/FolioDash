import { type IsoDate, formatDateLong, parseIsoDate } from "../values/iso-date";
import { type EuroCents, addCents, subtractCents } from "../values/money";
import type { FundCommand } from "./import-plan";
import { type Fund, type Holding, type LedgerState, type Snapshot, validateLedger } from "../portfolio/ledger";

export type StatementChangeResult =
  { readonly ok: true; readonly state: LedgerState } | { readonly ok: false; readonly message: string };

const NONE = 0 as EuroCents;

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

class Refusal extends Error {}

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
}

/**
 * Corrects one saved statement as one change, or not at all: the figures of any of its funds, and the date it is of.
 * A date stays between the statements on either side, so no statement changes place.
 */
export function amendStatements(
  state: LedgerState,
  date: IsoDate,
  corrections: readonly StatementCorrection[],
  revision: string,
  movedTo: IsoDate = date,
): StatementChangeResult {
  if (corrections.length === 0 && movedTo === date) return { ok: false, message: "There is nothing to correct." };
  let result: StatementChangeResult = { ok: true, state: { ...state, revision } };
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
  const next: LedgerState = {
    ...state,
    // A fund starts at the first statement that lists it, which takes the new date with it.
    funds: state.funds.map((fund) => (fund.firstDate === from ? { ...fund, firstDate: to } : fund)),
    snapshots: state.snapshots.map((snapshot, at) => (at === index ? { ...snapshot, date: to } : snapshot)),
  };
  const issue = validateLedger(next, "valuation-date")[0];
  return issue === undefined ? { ok: true, state: next } : { ok: false, message: issue.message };
}

/**
 * Corrects one fund on the statement of `date`: its value, and the money put in or taken out, from which net invested
 * is recalculated on it and on every later one. What each statement records as bought or sold stays as it was. The
 * first statement holds opening balances, so only its value can be corrected.
 */
export function amendStatement(
  state: LedgerState,
  date: IsoDate,
  correction: StatementCorrection,
  revision: string,
): StatementChangeResult {
  const { isin, moneyIn, moneyOut } = correction;
  const comment = correction.comment.trim();
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  const saved = state.snapshots[index];
  const holding = saved?.holdings[isin];
  if (saved === undefined || holding === undefined) return { ok: false, message: "That statement is no longer saved." };
  const value = correction.value ?? holding.value;
  if (index === 0 && (moneyIn !== holding.moneyIn || moneyOut !== holding.moneyOut))
    return { ok: false, message: "The first statement holds opening balances, not money put in or taken out." };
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

  const nameOf = (of: string): string => state.funds.find((fund) => fund.isin === of)?.name ?? of;
  const corrected =
    index === 0 ? { ...holding, value } : { ...holding, value, moneyIn, moneyOut, comment, cashVerified: true };
  const amended: Snapshot = {
    ...saved,
    fundsSubtotal: (saved.fundsSubtotal + value - holding.value) as EuroCents,
    holdings: { ...saved.holdings, [isin]: corrected },
  };
  const snapshots = state.snapshots.slice(0, index);
  if (index === 0) snapshots.push(amended);
  try {
    for (const snapshot of [...(index === 0 ? [] : [amended]), ...state.snapshots.slice(index + 1)])
      snapshots.push(replay(snapshots.at(-1), snapshot, nameOf));
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
  const next: LedgerState = { revision, funds: state.funds, snapshots };
  const issue = validateLedger(next, "valuation-date")[0];
  return issue === undefined ? { ok: true, state: next } : { ok: false, message: issue.message };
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

function sum(first: EuroCents, second: EuroCents): EuroCents {
  const total = addCents(first, second);
  if (total === null) throw new Refusal("The money amounts are too large to add together.");
  return total;
}

function carryMoney(removed: Snapshot, next: Snapshot): Snapshot {
  const holdings = { ...next.holdings };
  for (const [isin, gone] of Object.entries(removed.holdings)) {
    const holding = holdings[isin];
    if (holding === undefined) continue;
    // A sale or a repurchase made in the deleted month is now first seen in the next one.
    const action =
      gone.action === "Close" && holding.action === "Closed"
        ? "Close"
        : gone.action === "Reopen" && holding.action === "Keep"
          ? "Reopen"
          : holding.action;
    holdings[isin] = {
      ...holding,
      action,
      // The explanation goes where the money goes.
      comment: holding.comment === "" ? gone.comment : holding.comment,
      moneyIn: sum(gone.moneyIn, holding.moneyIn),
      moneyOut: sum(gone.moneyOut, holding.moneyOut),
      cashVerified: gone.cashVerified && holding.cashVerified,
    };
  }
  return { ...next, holdings };
}

/** The same statement, following `previous`. */
function replay(previous: Snapshot | undefined, snapshot: Snapshot, nameOf: (isin: string) => string): Snapshot {
  const date = formatDateLong(snapshot.date);
  const holdings: Record<string, Holding> = {};
  for (const isin of new Set([...Object.keys(previous?.holdings ?? {}), ...Object.keys(snapshot.holdings)])) {
    const before = previous?.holdings[isin];
    const holding = snapshot.holdings[isin];
    if (holding === undefined) {
      if (before === undefined) continue;
      if (before.status !== "closed")
        throw new Refusal(`The statement of ${date} does not list ${nameOf(isin)}, which was still held before it.`);
      holdings[isin] = {
        ...before,
        moneyIn: NONE,
        moneyOut: NONE,
        action: "Closed",
        cashVerified: true,
        comment: "",
      };
    } else if (previous === undefined) {
      if (holding.status !== "active")
        throw new Refusal(`${nameOf(isin)} was already sold by ${date}, so the history cannot start there.`);
      holdings[isin] = {
        ...holding,
        moneyIn: NONE,
        moneyOut: NONE,
        action: "Start",
      };
    } else {
      const action =
        before === undefined
          ? "Add"
          : before.status === "closed"
            ? holding.status === "closed"
              ? "Closed"
              : "Reopen"
            : holding.status === "closed"
              ? "Close"
              : "Keep";
      // A recorded purchase or sale stays exactly that, or the change is refused: turned into something else it would
      // be counted twice, or its result lost. A later month that merely kept the fund, or showed it as sold, must not
      // become a sale or a purchase that was never recorded either.
      const recorded = holding.action === "Add" || holding.action === "Reopen" || holding.action === "Close";
      if (recorded && action !== holding.action)
        throw new Refusal(
          `The statement of ${date} records ${holding.action === "Close" ? "selling" : "buying"} ${nameOf(isin)}, ` +
            "which this change would count twice or lose. Delete that statement first.",
        );
      if (action === "Close" && holding.action !== "Close")
        throw new Refusal(
          `The statement of ${date} shows ${nameOf(isin)} as already sold, but it would still be held before it.`,
        );
      if (action === "Reopen" && holding.action !== "Reopen")
        throw new Refusal(
          `The statement of ${date} still holds ${nameOf(isin)}, but it would be sold before it and not bought again.`,
        );
      const netInvested = subtractCents(sum(before?.netInvested ?? NONE, holding.moneyIn), holding.moneyOut);
      if (netInvested === null) throw new Refusal("The money amounts are too large to add together.");
      holdings[isin] = { ...holding, netInvested, action };
    }
  }
  return { ...snapshot, holdings };
}

/**
 * The decisions that now describe a recalculated statement, so checking it against its bank statement replays what is
 * saved. A preferred fund name given earlier is kept, and so is the ISIN the bank lists a fund under.
 */
export function decisionsFor(snapshot: Snapshot, earlier: readonly FundCommand[]): readonly FundCommand[] {
  const before = new Map(earlier.map((command) => [command.isin, command]));
  return Object.entries(snapshot.holdings).map(([isin, holding]) => {
    const { name, listedAs, correctedValue } = before.get(isin) ?? {};
    return {
      isin,
      action: holding.action,
      moneyIn: holding.moneyIn,
      moneyOut: holding.moneyOut,
      comment: holding.comment,
      ...(holding.action === "Start" ? { openingNetInvested: holding.netInvested } : {}),
      ...(name === undefined ? {} : { name }),
      ...(listedAs === undefined ? {} : { listedAs }),
      ...(correctedValue === undefined ? {} : { correctedValue }),
    };
  });
}
