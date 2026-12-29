import type { Holding, LedgerState, Snapshot } from "../../portfolio/ledger";
import { formatDateLong } from "../../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../../values/money";

/** Why a change to a saved statement cannot be made, in the words the person reads. */
export class Refusal extends Error {}

/** The name a fund is known by, or its identity where the history does not hold it. */
export const nameIn = (state: Pick<LedgerState, "funds">, isin: string): string =>
  state.funds.find((fund) => fund.isin === isin)?.name ?? isin;

/** Two amounts added, refused where the total cannot be held exactly. */
export function sum(first: EuroCents, second: EuroCents): EuroCents {
  const total = addCents(first, second);
  if (total === null) throw new Refusal("The money amounts are too large to add together.");
  return total;
}

/**
 * The money a line records. An opening balance is no movement, so once it has to be one it counts as paid in, or as taken
 * out where more had come out than went in: net invested afterwards is then the same.
 */
export function recordedMoney(holding: Holding): Pick<Holding, "moneyIn" | "moneyOut"> {
  const { action, netInvested, moneyIn, moneyOut } = holding;
  if (action !== "Start") return { moneyIn, moneyOut };
  return netInvested >= 0
    ? { moneyIn: netInvested, moneyOut: ZERO_CENTS }
    : { moneyIn: ZERO_CENTS, moneyOut: (0 - netInvested) as EuroCents };
}

/** The statement after a removed one, with the money of the removed lines counted in it. */
export function carryMoney(removed: Snapshot, next: Snapshot): Snapshot {
  const holdings = { ...next.holdings };
  for (const [isin, gone] of Object.entries(removed.holdings)) {
    const holding = holdings[isin];
    if (holding === undefined) continue;
    const money = recordedMoney(gone);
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
      moneyIn: sum(money.moneyIn, holding.moneyIn),
      moneyOut: sum(money.moneyOut, holding.moneyOut),
      cashVerified: gone.cashVerified && holding.cashVerified,
    };
  }
  return { ...next, holdings };
}

/** The same statement, following `previous`. */
export function replay(previous: Snapshot | undefined, snapshot: Snapshot, nameOf: (isin: string) => string): Snapshot {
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
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
        action: "Closed",
        cashVerified: true,
        comment: "",
      };
    } else if (previous === undefined) {
      if (holding.status !== "active")
        throw new Refusal(`${nameOf(isin)} was already sold by ${date}, so the history cannot start there.`);
      holdings[isin] = {
        ...holding,
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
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
      const netInvested = subtractCents(sum(before?.netInvested ?? ZERO_CENTS, holding.moneyIn), holding.moneyOut);
      if (netInvested === null) throw new Refusal("The money amounts are too large to add together.");
      holdings[isin] = { ...holding, netInvested, action };
    }
  }
  return { ...snapshot, holdings };
}
