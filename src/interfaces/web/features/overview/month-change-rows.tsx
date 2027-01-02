import type { JSX, RefObject } from "preact";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { toneOf } from "../../presentation/tone";
import type { MonthChange, MonthChangeRow } from "./model/month-change/month-change";
import { reportHref } from "../../presentation/links/report-link";
import { Icon } from "../../shared/ui/icons";
import { Percent, Signed } from "../../presentation/figures/signed-figures";

/**
 * The card's header (portfolio-mobile-redesign.md, Month on month gain): a grey label naming the month, which opens its report, then the
 * month's change large with its percentage beside it, green for a gain and red for a loss. It is the only large figure
 * in the card.
 */
export function MonthChangeHeader(props: { readonly change: MonthChange }): JSX.Element {
  const { change } = props;
  return (
    <div class="month-change-header">
      <p class="month-change-label">
        <a
          class="month-change-report plain"
          href={reportHref(change.period)}
          aria-label={`${change.label}, open report`}
        >
          {change.label}
          <Icon name="chevron" size={16} />
        </a>
      </p>
      <p class="month-change-total">
        <span class="month-change-amount">
          <Signed cents={change.gain} />
        </span>
        <span class="month-change-percent">
          <Percent ratio={change.percent} signed />
        </span>
      </p>
    </div>
  );
}

/** One fund's size of move: a small pill at zero, and a bar growing from it to the right for a gain, left for a loss. */
function Diverging(props: { readonly row: MonthChangeRow; readonly arriving: boolean }): JSX.Element {
  const tone = toneOf(props.row.gain);
  const bar = (
    <span
      class={`diverge-bar ${tone ?? ""} ${props.arriving ? chartArrivalClass("segment") : ""}`}
      style={{
        inlineSize: `${String(Math.round(props.row.size * 1000) / 10)}%`,
      }}
    />
  );
  return (
    <span class="diverge" aria-hidden="true">
      <span class="diverge-lane left">{tone === "loss" && bar}</span>
      <span class="diverge-pill" />
      <span class="diverge-lane right">{tone !== "loss" && bar}</span>
    </span>
  );
}

function RowFigures(props: { readonly row: MonthChangeRow }): JSX.Element {
  return (
    <span class="month-fund-figures">
      <Signed cents={props.row.gain} />
      {props.row.percent !== null && (
        <span class="month-fund-percent">
          <Percent ratio={props.row.percent} signed />
        </span>
      )}
    </span>
  );
}

/**
 * Where the month's change came from, fund by fund, largest move first (owner decision 2026-12-10: a row opens its
 * fund; there is no chevron, and its hover, focus and press feedback and its accessible name say so). The rows are
 * shown only when they add up to the header's total, so a breakdown is never invented. A row that sums the funds that
 * did not fit opens the month's report, which lists them all.
 */
export function MonthByFund(props: {
  readonly change: MonthChange;
  /** The box whose height glides when a month has more or fewer rows. */
  readonly box: RefObject<HTMLDivElement | null>;
  /** The rows rise with the page they arrive with, never when a month is chosen. */
  readonly arriving: boolean;
}): JSX.Element | null {
  const { change, box, arriving } = props;
  if (change.rows.length === 0) return null;
  return (
    <div ref={box} class="month-by-fund">
      <p class="month-by-fund-label">By fund</p>
      <ul class="month-fund-list" data-spread-rows>
        {change.rows.map((row, index) => (
          // Keyed by its place: another month is the same rows with other funds in them.
          <li key={index} class={arriving ? chartArrivalClass("rise") : undefined} style={chartArrivalOrder(index)}>
            <a class="month-fund" href={row.isin === null ? reportHref(change.period) : `#fund/${row.isin}`}>
              <span class="month-fund-name">
                {row.name}
                <span class="visually-hidden">{row.isin === null ? ", open report" : ", open fund"}</span>
              </span>
              <RowFigures row={row} />
              <Diverging row={row} arriving={arriving} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
