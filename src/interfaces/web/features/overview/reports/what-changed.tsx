import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { monthKey } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { dateStages } from "../../../presentation/figures/staged-date";
import { TOTAL_GAIN } from "../../../presentation/figures/gain-names";
import { SignedPair } from "../../../presentation/figures/signed-figures";
import { Amount } from "../../../presentation/privacy/privacy";
import { Card } from "../../../shared/controls/cards/card";
import { RowLink } from "../../../shared/controls/row-link";
import { ListRow } from "../../../shared/controls/rows/list-row";
import { useHeightGlide } from "../../../shared/motion/height-glide";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import type { OverviewFund, OverviewMonth } from "../model/overview-model";
import { LargestMoves } from "./largest-moves";
import { monthGainName, monthStages } from "./month-words";

/** The money of a month in one line, what was paid in first. */
function Moved(props: { readonly money: OverviewMonth["money"] }): JSX.Element {
  const { paid, received } = props.money;
  if (paid === 0 && received === 0) return <>No money in or out</>;
  const part = (words: readonly [string, string], cents: EuroCents | null, more: boolean): JSX.Element | null =>
    cents === 0 ? null : (
      <span class="moved-part">
        <LengthStages words={words} />
        <span>
          <Amount cents={cents} />
          {more && ","}
        </span>
      </span>
    );
  return (
    <span class="moved">
      {part(["You paid", "Paid"], paid, received !== 0)}
      {part(paid === 0 ? ["You received", "Received"] : ["you received", "received"], received, false)}
    </span>
  );
}

/**
 * What changed in a month: how far the portfolio's value moved, then the two things that moved it, the person's own money
 * and the funds, which add up to it. Every figure comes from the overview model. Nothing here changes height with the
 * month, so the funds under it stand still while the months are stepped through.
 */
export function WhatChanged(props: {
  readonly month: OverviewMonth;
  readonly funds: readonly OverviewFund[];
  /** The month is not over yet. */
  readonly open: boolean;
}): JSX.Element {
  const { month } = props;
  const { change, money } = month;
  const card = useRef<HTMLElement>(null);
  useHeightGlide(card, month.date, Infinity, ["--time-notice", "--ease-morph"]);
  const recorded = money.paid !== 0 || money.received !== 0 || money.opening !== 0;
  return (
    <Card as="section" ref={card} class="cell-8 report-change" title="What changed" titleId="change-heading">
      <div class="report-answer" data-first={change === null ? "" : undefined}>
        <p class="month-change-label">
          {change === null ? "No earlier month to compare with" : "Change in portfolio value"}
        </p>
        {/* In the first month both keep their room, and say nothing. */}
        <p class="month-change-amount" aria-hidden={change === null ? "true" : undefined}>
          {change === null ? "0" : <Amount cents={change.value} signed />}
        </p>
        <p class="report-from" aria-hidden={change === null ? "true" : undefined}>
          {change === null ? (
            "0"
          ) : (
            <>
              <span>
                From <Amount cents={change.from.value} /> on
              </span>{" "}
              <LengthStages words={dateStages(change.from.date)} />
            </>
          )}
        </p>
      </div>
      <div class="report-why">
        <p class="month-by-fund-label">Where it came from</p>
        {change === null ? (
          <ul class="list-rows report-causes">
            <ListRow
              title="Net invested"
              detail="Put in by your first statement"
              figure={<Amount cents={month.invested} />}
            />
            <ListRow
              title={TOTAL_GAIN[0]}
              detail="Made before your first statement"
              figure={<SignedPair cents={month.gain} ratio={month.gainPercent} />}
            />
          </ul>
        ) : (
          <ul class="list-rows report-causes">
            <ListRow
              title="Net invested"
              detail={<Moved money={money} />}
              figure={<Amount cents={change.invested} signed />}
            />
            <ListRow
              title={<LengthStages words={monthGainName(props.open)} />}
              detail={<LargestMoves month={month} funds={props.funds} />}
              figure={<SignedPair cents={month.monthlyGain} ratio={month.monthlyGainPercent} />}
            />
          </ul>
        )}
      </div>
      {recorded ? (
        <RowLink
          href={`#activity/${monthKey(month.period)}`}
          detail={<LengthStages words={monthStages(month.period)} />}
        >
          Activity
        </RowLink>
      ) : (
        <p class="report-no-activity">
          <span>Activity</span>
          <span>None</span>
        </p>
      )}
    </Card>
  );
}
