import { type Holding, type LedgerState, type Snapshot, isSafeFundName } from "../../portfolio/ledger";
import { fundIdFor, nameFundId } from "../../values/isin";
import type { IsoDate } from "../../values/iso-date";
import { type EuroCents, ZERO_CENTS, subtractCents } from "../../values/money";
import { Refusal, nameIn, sum } from "./replay";
import { takeOff } from "./take-off";

/** A change to which funds a statement holds: any of them on the newest one, and only `remove` on an older one. */
export type FundChange =
  /** A fund the statement missed. `isin` is as typed, and may be left empty, as on a statement typed by hand. */
  | {
      readonly kind: "add";
      readonly isin: string;
      readonly name: string;
      readonly moneyIn: EuroCents;
      readonly value: EuroCents;
    }
  /** All of it was sold; `moneyOut` is what was got back. */
  | { readonly kind: "sold"; readonly isin: string; readonly moneyOut: EuroCents }
  /** The sale recorded on this statement did not happen. */
  | { readonly kind: "kept"; readonly isin: string; readonly value: EuroCents }
  /** A fund sold on an earlier statement was bought again. */
  | { readonly kind: "rebought"; readonly isin: string; readonly value: EuroCents; readonly moneyIn: EuroCents }
  /** The fund should not be on this statement, the first that lists it. `takingOff` says what that does. */
  | { readonly kind: "remove"; readonly isin: string };

/** Makes the changes to the statement of `date` one after another, or throws the `Refusal` of the first that does not fit. */
export function changeFunds(state: LedgerState, date: IsoDate, changes: readonly FundChange[]): LedgerState {
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  if (index < 0) throw new Refusal("That statement is no longer saved.");
  const newest = index === state.snapshots.length - 1;
  return changes.reduce((next, change) => {
    if (change.kind === "remove") return takeOff(next, date, change.isin);
    if (!newest) throw new Refusal("To add or sell a fund, edit your newest statement.");
    return changeFund(next, next.snapshots[index - 1], change);
  }, state);
}

/**
 * The identity an added fund would take. Without an ISIN, a name the history already has means that fund, or two funds
 * would stand under one name.
 */
function addedId(state: LedgerState, { isin, name }: Extract<FundChange, { kind: "add" }>): string | null {
  const id = fundIdFor(isin, name.trim());
  if (isin.trim() !== "") return id;
  return state.funds.find((fund) => nameFundId(fund.name) === id)?.isin ?? id;
}

/** One change to the newest statement, which follows `previous`; none when that statement is the first. */
function changeFund(
  state: LedgerState,
  previous: Snapshot | undefined,
  change: Exclude<FundChange, { kind: "remove" }>,
): LedgerState {
  const snapshot = state.snapshots.at(-1);
  if (snapshot === undefined) throw new Refusal("That statement is no longer saved.");
  const isin = change.kind === "add" ? addedId(state, change) : change.isin;
  if (isin === null) throw new Refusal("Enter a valid ISIN, including its check digit, or leave it empty.");
  const holding = snapshot.holdings[isin];
  const nameOf = nameIn(state, isin);
  const amounts = (value: EuroCents, ...money: readonly EuroCents[]): void => {
    if (!Number.isSafeInteger(value) || value < 0) throw new Refusal("A value cannot be negative.");
    if (money.some((amount) => !Number.isSafeInteger(amount) || amount < 0))
      throw new Refusal("Money in and out cannot be negative.");
  };
  const put = (next: Holding, funds = state.funds): LedgerState => {
    const holdings = { ...snapshot.holdings, [isin]: next };
    const fundsSubtotal = Object.values(holdings).reduce((total, each) => sum(total, each.value), ZERO_CENTS);
    return { ...state, funds, snapshots: [...state.snapshots.slice(0, -1), { ...snapshot, fundsSubtotal, holdings }] };
  };
  const counted = (
    value: EuroCents,
    moneyIn: EuroCents,
    moneyOut: EuroCents,
    action: Holding["action"],
    comment: string,
  ): Holding => {
    const netInvested = subtractCents(sum(previous?.holdings[isin]?.netInvested ?? ZERO_CENTS, moneyIn), moneyOut);
    if (netInvested === null) throw new Refusal("The money amounts are too large to add together.");
    const status = action === "Close" ? "closed" : "active";
    return { value, netInvested, moneyIn, moneyOut, status, action, cashVerified: true, comment };
  };

  if (change.kind === "add") {
    const name = change.name.trim();
    if (!isSafeFundName(name)) throw new Refusal("Enter a valid fund name.");
    amounts(change.value, change.moneyIn);
    if (holding !== undefined)
      throw new Refusal(
        holding.action === "Close"
          ? `${nameOf} was sold on this statement. Choose that you did not sell it.`
          : holding.status === "closed"
            ? `${nameOf} was sold earlier. Choose that you bought it again.`
            : `${nameOf} is already on this statement.`,
      );
    const added = counted(change.value, change.moneyIn, ZERO_CENTS, "Add", "");
    // The first statement holds opening balances: what had been paid in by then, and no movement.
    return put(previous === undefined ? { ...added, moneyIn: ZERO_CENTS, action: "Start" } : added, [
      ...state.funds,
      { isin, name, fullName: name, firstDate: snapshot.date },
    ]);
  }

  if (holding === undefined) throw new Refusal("That fund is not on this statement.");
  if (previous === undefined)
    throw new Refusal("Your first statement holds what you had then, so a fund cannot be sold or bought again on it.");

  if (change.kind === "sold") {
    amounts(ZERO_CENTS, change.moneyOut);
    if (holding.status === "closed") throw new Refusal(`${nameOf} is already sold.`);
    if (holding.action !== "Keep")
      throw new Refusal(`${nameOf} was bought on this statement, so it cannot also be sold on it.`);
    return put(counted(ZERO_CENTS, holding.moneyIn, change.moneyOut, "Close", holding.comment));
  }
  if (change.kind === "kept") {
    amounts(change.value);
    if (holding.action === "Closed")
      throw new Refusal(`${nameOf} was sold on an earlier statement. Choose that you bought it again.`);
    if (holding.action !== "Close") throw new Refusal(`${nameOf} is not recorded as sold on this statement.`);
    // What was got back goes with the sale, and so does what was said about it.
    return put(counted(change.value, holding.moneyIn, ZERO_CENTS, "Keep", ""));
  }
  amounts(change.value, change.moneyIn);
  if (holding.action === "Close")
    throw new Refusal(`${nameOf} was sold on this statement. Choose that you did not sell it.`);
  if (holding.action !== "Closed") throw new Refusal(`${nameOf} is already held.`);
  return put(counted(change.value, change.moneyIn, holding.moneyOut, "Reopen", holding.comment));
}
