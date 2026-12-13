import type { JSX } from "preact";
import { formatDateBrief, MONTH_NAMES, monthSerial, type IsoDate } from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import { Amount } from "../../presentation/privacy/privacy";
import { Icon } from "../../shared/ui/icons";
import type { HeadlineChange, OverviewHeadline, OverviewKpi } from "./model/overview-model";
import { Percent, Signed } from "./parts";

/** A month's name, for example `November`, from any day in it. */
function monthName(date: IsoDate): string {
  // monthSerial counts months from year 0, so the remainder is the month from 0 to 11.
  return MONTH_NAMES[monthSerial(date) % 12] as string;
}

/** One row of the ledger: its label, then an amount and a percentage, each on its own shared edge. */
function LedgerRow(props: {
  readonly label: string;
  readonly kind: "invested" | "gain" | "month";
  readonly children: JSX.Element | JSX.Element[];
}): JSX.Element {
  return (
    <div class={`value-ledger-row value-ledger-${props.kind}`}>
      <dt>{props.label}</dt>
      {props.children}
    </div>
  );
}

function ChangeFigures(props: { readonly cents: EuroCents | null; readonly ratio: number | null }): JSX.Element[] {
  return [
    <dd key="amount" class="value-ledger-amount">
      <Signed cents={props.cents} />
    </dd>,
    <dd key="percent" class="value-ledger-percent">
      <Percent ratio={props.ratio} signed />
    </dd>,
  ];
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
  const latestLabel = headline.inProgress ? "Month so far" : monthName(lastDate);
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
 * The Portfolio value card (the total of all funds; a fund's own page has its Fund value card): the date and number of funds on the title line, the value, then a ledger of what it is made of
 * and how it moved, and the one action that belongs to it. Every figure comes from the overview model; nothing here
 * calculates. The value still excludes account cash, as before.
 */
export function PortfolioValueCard(props: {
  readonly lastDate: IsoDate;
  readonly value: EuroCents;
  readonly invested: EuroCents;
  readonly gain: OverviewKpi | undefined;
  readonly headline: OverviewHeadline;
  readonly fundCount: number;
}): JSX.Element {
  const months = monthRows(props.headline, props.lastDate);
  return (
    <div class="card hero value-card cell-4">
      <h2 id="overview-heading" class="value-card-title">
        Portfolio value
        <span class="value-card-context">
          {" · "}
          {formatDateBrief(props.lastDate)}
          {" · "}
          {props.fundCount === 1 ? "1 fund" : `${String(props.fundCount)} funds`}
        </span>
      </h2>
      <p class="hero-value">
        <Amount cents={props.value} />
      </p>
      <dl class="value-ledger hero-gain">
        <LedgerRow label="Net invested" kind="invested">
          <dd class="value-ledger-amount">
            <Amount cents={props.invested} />
          </dd>
        </LedgerRow>
        <LedgerRow label="Total gain" kind="gain">
          <ChangeFigures cents={props.gain?.amount ?? null} ratio={props.gain?.percent ?? null} />
        </LedgerRow>
        {months}
      </dl>
      <a class="hero-action value-card-action" href="#import">
        <Icon name="import" size={20} /> Add statement
      </a>
    </div>
  );
}
