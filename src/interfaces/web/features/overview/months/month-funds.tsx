import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type { OverviewFund, OverviewMonth } from "../model/overview-model";
import { fundColourSlots } from "../model/fund-colours";
import { HoldingsList } from "../holdings-list";
import { useHoldingsMotion } from "../use-holdings-motion";

const unpointed = (): void => undefined;

/**
 * The funds of the chosen statement, as the Portfolio's own Holdings boxes (portfolio-mobile-redesign.md, Month by
 * month). A fund the statement did not hold is left out; the figures of each box are the fund's at that statement,
 * from the same core metrics as the Portfolio's, and the colour keys are the Portfolio's.
 */
export function MonthFunds(props: {
  readonly funds: readonly OverviewFund[];
  readonly month: OverviewMonth;
}): JSX.Element {
  const slots = fundColourSlots(props.funds);
  const held = props.funds.flatMap((fund) => {
    const row = props.month.funds.find((entry) => entry.isin === fund.isin);
    return row?.point == null ? [] : [{ ...fund, status: row.status, latest: row.point }];
  });
  const open = held.filter((fund) => fund.status !== "closed").length;
  // A fund the new statement did not hold stays while it fades and the boxes after it glide up; one it did hold fades in.
  const card = useRef<HTMLElement>(null);
  const {
    fresh,
    funds: listed,
    leaving,
  } = useHoldingsMotion(card, {
    funds: props.funds,
    listedFunds: held,
    query: "",
    holdingsSort: null,
  });
  return (
    <section ref={card} class="card portfolio-holdings month-funds-card" aria-labelledby="month-funds-heading">
      <h2 id="month-funds-heading" class="card-title">
        Funds
      </h2>
      <p class="card-subtitle">
        {open} held{held.length > open ? ` · ${String(held.length - open)} closed` : ""}
      </p>
      <HoldingsList funds={listed} slots={slots} fresh={fresh} leaving={leaving} onPoint={unpointed} still />
    </section>
  );
}
