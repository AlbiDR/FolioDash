import type { JSX } from "preact";
import { dateStages } from "../../../presentation/figures/staged-date";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import { MONTH_NAMES, monthSerial, type IsoDate } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { Icon } from "../../../shared/ui/icons";
import type { HeadlineChange, OverviewHeadline, OverviewNow } from "../model/overview-model";
import { ChangeFigures, LedgerRow } from "../../../presentation/cards/value-ledger";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { marketKind } from "../../../presentation/charts/estimate/market-day";
import { MONTH_SO_FAR, TOTAL_GAIN } from "../../../presentation/figures/gain-names";
import { ValueCard } from "./value-card";
import { ButtonLink } from "../../../shared/controls/actions/button-link";

/** A month's name, for example `November`, from any day in it. */
function monthName(date: IsoDate): string {
  // monthSerial counts months from year 0, so the remainder is the month from 0 to 11.
  return MONTH_NAMES[monthSerial(date) % 12] as string;
}

function MonthRow(props: { readonly label: string; readonly change: HeadlineChange }): JSX.Element {
  return (
    <LedgerRow label={props.label} kind="month">
      <ChangeFigures cents={props.change.gain} ratio={props.change.percent} />
    </LedgerRow>
  );
}

/**
 * The month rows under Total gain (portfolio-mobile-redesign.md, Fund value card and its defaults). While the latest
 * month has no closing statement: "Month so far", then "Last month" once the month before is complete. When the latest
 * statement closes its month, one row named after that month. A missing close is named, never hidden. A single
 * statement has no month rows.
 */
function monthRows(headline: OverviewHeadline, lastDate: IsoDate): JSX.Element[] {
  const latestLabel = headline.inProgress ? MONTH_SO_FAR : monthName(lastDate);
  const rows: JSX.Element[] = [];
  if (headline.current !== null) {
    rows.push(<MonthRow key="current" label={latestLabel} change={headline.current} />);
  } else if (headline.missingClose !== null) {
    rows.push(
      <LedgerRow key="current" label={latestLabel} kind="month">
        <dd class="value-ledger-note">No close for {monthName(headline.missingClose)}</dd>
      </LedgerRow>,
    );
  }
  if (headline.inProgress && headline.previous !== null) {
    rows.push(<MonthRow key="previous" label="Last month" change={headline.previous} />);
  }
  return rows;
}

/**
 * The Portfolio value card (the total of all funds; a fund's own page has its Fund value card): the date and number of
 * funds under the title, the value, then a ledger of what it is made of and how it moved, and the one action that belongs
 * to it. Every figure comes from the overview model; nothing here
 * calculates. The value still excludes account cash, as before.
 */
export function PortfolioValueCard(props: { readonly now: OverviewNow; readonly fundCount: number }): JSX.Element {
  const { now } = props;
  const months = monthRows(now.headline, now.date);
  const [long, brief] = dateStages(now.date);
  const funds = countOf(props.fundCount, "fund");
  // "Market" and the number of funds in the words of the chart, whose newest day this is.
  const of =
    now.market === null
      ? funds
      : now.market.priced === now.market.held
        ? `${marketKind(now.market)} · ${funds}`
        : marketKind(now.market);
  return (
    <ValueCard
      headingId="overview-heading"
      title="Portfolio value"
      context={[<LengthStages key="of" words={[`${long} · ${of}`, `${brief} · ${of}`]} />]}
      class="cell-4"
      value={now.value}
      invested={{ label: "Net invested", cents: now.invested }}
      gain={{
        label: TOTAL_GAIN,
        cents: now.gain,
        ratio: now.gainPercent,
      }}
      rows={months.length > 0 ? months : undefined}
    >
      <Stratum step={4} holds="control">
        <ButtonLink level="primary" class="value-card-action" href="#import">
          <Icon name="import" size={20} current /> Add statement
        </ButtonLink>
      </Stratum>
    </ValueCard>
  );
}
