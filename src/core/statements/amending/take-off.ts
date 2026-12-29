import type { LedgerState } from "../../portfolio/ledger";
import { type IsoDate, formatDateLong } from "../../values/iso-date";
import type { EuroCents } from "../../values/money";
import { Refusal, carryMoney, nameIn, recordedMoney, replay } from "./replay";

/** What taking a fund off one statement does, or why it cannot be done. The money is what that statement records. */
export type TakingOff =
  | {
      readonly outcome: "refused";
      readonly why: "not-listed" | "listed-before" | "sold-next" | "only-fund";
      readonly message: string;
    }
  /** The fund stays in the history and starts at the next statement, which takes the money. */
  | {
      readonly outcome: "starts-later";
      readonly on: IsoDate;
      readonly moneyIn: EuroCents;
      readonly moneyOut: EuroCents;
    }
  /** No other statement lists the fund, so nothing of it is left, and its money goes with it. */
  | { readonly outcome: "leaves-history"; readonly moneyIn: EuroCents; readonly moneyOut: EuroCents };

/**
 * What taking a fund off the statement of `date` would do to `state`. Only the first statement that lists a fund can do
 * without it, because every later one has to say what became of it.
 */
export function takingOff(state: LedgerState, date: IsoDate, isin: string): TakingOff {
  const refused = (why: Extract<TakingOff, { outcome: "refused" }>["why"], message: string): TakingOff => ({
    outcome: "refused",
    why,
    message,
  });
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  const saved = state.snapshots[index];
  const line = saved?.holdings[isin];
  if (saved === undefined || line === undefined) return refused("not-listed", "That fund is not on this statement.");
  const name = nameIn(state, isin);
  if (state.snapshots[index - 1]?.holdings[isin] !== undefined)
    return refused("listed-before", `${name} was already on an earlier statement, so it cannot be taken off this one.`);
  const next = state.snapshots[index + 1];
  if (next?.holdings[isin]?.status === "closed")
    return refused(
      "sold-next",
      `${name} was sold on your next statement, ${formatDateLong(next.date)}, so it has to stay on this one.`,
    );
  // A fund sold earlier is only carried along, so it does not make a statement. A sale recorded here does.
  const others = Object.entries(saved.holdings).filter(([other]) => other !== isin);
  if (!others.some(([, other]) => other.status === "active" || other.action === "Close"))
    return refused("only-fund", `${name} is the only fund held on this statement, so it has to stay on it.`);
  const money = recordedMoney(line);
  return next === undefined
    ? { outcome: "leaves-history", ...money }
    : { outcome: "starts-later", on: next.date, ...money };
}

/** Takes a fund off the statement of `date`, moving its money as deleting that whole statement would. */
export function takeOff(state: LedgerState, date: IsoDate, isin: string): LedgerState {
  const effect = takingOff(state, date, isin);
  if (effect.outcome === "refused") throw new Refusal(effect.message);
  const index = state.snapshots.findIndex((snapshot) => snapshot.date === date);
  const saved = state.snapshots[index];
  const line = saved?.holdings[isin];
  const fund = state.funds.find((each) => each.isin === isin);
  if (saved === undefined || line === undefined || fund === undefined)
    throw new Refusal("That fund is not on this statement.");

  const holdings = Object.fromEntries(Object.entries(saved.holdings).filter(([held]) => held !== isin));
  const snapshots = [
    ...state.snapshots.slice(0, index),
    { ...saved, holdings, fundsSubtotal: (saved.fundsSubtotal - line.value) as EuroCents },
  ];
  const [next, ...later] = state.snapshots.slice(index + 1);
  if (next !== undefined)
    for (const snapshot of [carryMoney({ ...saved, holdings: { [isin]: line } }, next), ...later])
      snapshots.push(replay(snapshots.at(-1), snapshot, (of) => nameIn(state, of)));

  const others = state.funds.filter((each) => each !== fund);
  if (effect.outcome === "leaves-history") return { ...state, funds: others, snapshots };
  // Funds stand in the order they started, which a later change to the history counts on.
  const after = others.findIndex((each) => each.firstDate > effect.on);
  const place = after < 0 ? others.length : after;
  return { ...state, funds: others.toSpliced(place, 0, { ...fund, firstDate: effect.on }), snapshots };
}
