import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import { ROW_NAMES, ROW_VALUE, YEAR_TO_DATE_GAIN } from "../../../presentation/figures/gain-names";
import { SignedPair } from "../../../presentation/figures/signed-figures";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { reportsHref, stepTo } from "../../../presentation/links/report-link";
import { useRoom } from "../../../shared/ui/window/use-room";
import { ScreenIntro } from "../../../presentation/screen-intro";
import { Card } from "../../../shared/controls/cards/card";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { SelectField } from "../../../shared/controls/select-field";
import { useKept } from "../../../shared/hooks/use-kept";
import { useStepCamera } from "../../../shared/motion/step/step-camera";
import { RangeSelector } from "../../../shared/ui/range-selector";
import { useRowGlide } from "../../../shared/ui/use-row-glide";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";
import type { MonthOrder } from "../model/reports/month-funds";
import {
  REPORT_FIGURES,
  type ReportFigure,
  type ReportRow,
  type ReportYear,
  reportRows,
  reportYears,
  rowsBySize,
} from "../model/reports/report-list";
import type { OverviewModel } from "../model/overview-model";
import { moveLines } from "./largest-moves";
import { monthName } from "./month-words";
import { NoMonths } from "./no-months";
import { MarksLegend, markOf, monthMarks } from "./report-marks";
import { FIGURE_NAMES, ReportListRow, figureWords } from "./report-row";

const FUND_VALUE = "Fund value";
/** The gains with a column of their own; the total stands under the value. */
const COLUMNS = REPORT_FIGURES.filter((each) => each !== "total");

/** The orders by the size of a move, for the picker and for the head of the list. */
const ORDERS = [
  { id: "amount", label: "By amount", first: "Largest amount first" },
  {
    id: "percentage",
    label: "By percentage",
    first: "Largest percentage first",
  },
] as const;

/** Where the list changes its layout, in pixels at the usual text size (reports-list.css). */
const WIDTHS = [288, 321, 328, 345, 352, 576, 640, 760, 1144, 1313] as const;

/** What another figure changes: it comes in from its side of the switch. */
const FIGURE_PARTS = [
  ".report-row[data-near] .report-row-gain[data-chosen]",
  ".report-row[data-near] .report-row-name",
];
/** What another fund or another kind of list changes. */
const LIST_PARTS = [".report-year > :is(.card-head, .card-title, .card-subtitle, .report-columns, .list-rows)"];
/** The longest way, in windows, a month still glides to its place in another order. */
const FARTHEST = 1.5;

/** What the result beside a year covers. */
function yearStages(year: ReportYear): StagedWords {
  if (year.running) return [YEAR_TO_DATE_GAIN[1], YEAR_TO_DATE_GAIN[2]];
  if (year.until !== null) {
    const last = monthName(year.until.period);
    return [`Until ${last}`, `Until ${last.slice(0, 3)}`];
  }
  if (year.since === null) return "Full year";
  const name = monthName(year.since.period);
  return [`Since ${name}`, `Since ${name.slice(0, 3)}`];
}

/** Marks the months in the window, so a change moves only what somebody sees. */
function useNearMarks(list: { readonly current: HTMLElement | null }, key: string): void {
  useLayoutEffect(() => {
    const seen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) target.toggleAttribute("data-near", isIntersecting);
    });
    for (const row of list.current?.querySelectorAll(".report-row") ?? []) seen.observe(row);
    return () => {
      seen.disconnect();
    };
  }, [key]);
}

/**
 * Reports: every month of the portfolio, or of one fund, newest first in the card of its year, each the way into its own
 * report. A month says what it was worth, what it gained and which funds moved most; a wide page shows all its gains at
 * once, a narrower one the one that is chosen. Ordered by the size of a move, the years give way to one list. Every figure
 * comes from the overview model; the list only orders them (model/reports/report-list.ts).
 */
export function ReportsView(props: {
  readonly model: OverviewModel;
  /** The fund the address names; absent for the whole portfolio. */
  readonly fund?: string | undefined;
}): JSX.Element {
  if ((props.model.now?.months.length ?? 0) === 0)
    return (
      <section class="screen" aria-label="Reports">
        <NoMonths />
      </section>
    );
  return <Reports {...props} />;
}

function Reports({ model, fund }: Parameters<typeof ReportsView>[0]): JSX.Element {
  const isin = model.funds.some((each) => each.isin === fund) ? fund : undefined;
  const whole = isin === undefined;
  const [figure, setFigure] = useKept<ReportFigure>("reports-figure", "month");
  const [chosenOrder, setOrder] = useKept<MonthOrder>("reports-sort", "");
  const hidden = usePrivacy();
  // An order by amount says which hidden amount is larger, so it waits until amounts are shown.
  const order = hidden && chosenOrder === "amount" ? "" : chosenOrder;
  const rows = useMemo(() => reportRows(model, isin), [model, isin]);
  const years = useMemo(() => reportYears(rows, model.now?.months.at(-1)?.period), [rows]);
  // A year ranks its own months, and the one list of all of them ranks them all.
  const marked = useMemo(() => {
    const groups = order === "" ? years.map((year) => year.rows.toReversed()) : [rows];
    return new Map(
      groups.flatMap((group) => {
        const marks = monthMarks(group, order);
        return group.map((row, position) => [row, markOf(marks, position)] as const);
      }),
    );
  }, [rows, years, order]);
  const [, chosenName, chosenShort] = FIGURE_NAMES[figure];

  // Another figure comes in from its side of the switch. Another fund or kind of list is a step of the whole list, as on
  // Activity, and between the two orders the months glide to their places.
  const screen = useRef<HTMLElement>(null);
  // First: what follows measures the rows where this puts them.
  useRoom(screen, "reports", WIDTHS);
  const place = String(model.funds.findIndex((each) => each.isin === isin) + 1).padStart(3, "0");
  useNearMarks(screen, `${place} ${order}`);
  useStepCamera(screen, String(REPORT_FIGURES.indexOf(figure)), FIGURE_PARTS, `${String(hidden)} ${place} ${order}`);
  useStepCamera(screen, `${place} ${order === "" ? "0" : "1"}`, LIST_PARTS, hidden);
  useRowGlide(screen, ".report-row", order, FARTHEST, { saysOnly: hidden });

  const columns = (
    <div class="report-columns" aria-hidden="true">
      <span>Month</span>
      <span data-figure="value">
        <span class="report-columns-both">Value and total gain</span>
        <span class="report-columns-chosen">
          <LengthStages
            words={[
              `Value and ${chosenName.charAt(0).toLowerCase()}${chosenName.slice(1)}`,
              `Value and ${chosenShort}`,
            ]}
          />
        </span>
      </span>
      {COLUMNS.map((each) => (
        <span key={each} data-figure={each}>
          <LengthStages words={FIGURE_NAMES[each]} beside={ROW_NAMES} />
        </span>
      ))}
      {whole && <span data-figure="funds">Largest moves</span>}
    </div>
  );
  const listOf = (listed: readonly ReportRow[]): JSX.Element => (
    <ul
      class="list-rows drawn-in-sight"
      style={{
        "--rows": String(listed.length),
        "--lines": String(whole ? listed.reduce((lines, { month }) => lines + moveLines(month), 0) : 0),
      }}
    >
      {listed.map((row) => (
        <ReportListRow
          key={row.month.period}
          row={row}
          chosen={figure}
          mark={marked.get(row)}
          valueName={whole ? ROW_VALUE[0] : FUND_VALUE}
          funds={whole ? model.funds : undefined}
          order={order}
        />
      ))}
    </ul>
  );
  const ordered = ORDERS.find(({ id }) => id === order);

  return (
    <section ref={screen} class={whole ? "dash reports reports-all" : "dash reports"} aria-label="Reports">
      <div class="cell-12 reports-top">
        <ScreenIntro>Every month of your portfolio, and what changed in it.</ScreenIntro>
        <SelectField
          label="Funds"
          labelHidden
          class="reports-funds"
          value={isin ?? ""}
          onChange={(next) => {
            stepTo(reportsHref(next === "" ? undefined : next));
          }}
        >
          <option value="">All funds</option>
          {model.funds.map((each) => (
            <option key={each.isin} value={each.isin}>
              {each.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Sort"
          labelHidden
          class="reports-sort"
          value={order}
          hint={hidden ? "By amount needs amounts shown." : undefined}
          hintHidden
          onChange={(next) => {
            setOrder(next as MonthOrder);
          }}
        >
          <option value="">Newest first</option>
          {ORDERS.map(({ id, label }) => (
            <option key={id} value={id} disabled={id === "amount" && hidden}>
              {label}
            </option>
          ))}
        </SelectField>
        <div class="reports-figure">
          <RangeSelector
            label="Gain shown"
            options={REPORT_FIGURES.map((id) => ({ id, label: figureWords(id) }))}
            value={figure}
            onChange={setFigure}
          />
        </div>
      </div>
      {/* The cards keep their places, so what stands in the first one steps out of it and the next comes in. */}
      {ordered !== undefined ? (
        <Card
          key={0}
          as="section"
          class="cell-12 report-year"
          title="All months"
          titleId="all-months"
          subtitle={ordered.first}
        >
          {columns}
          {listOf(rowsBySize(rows, ordered.id, isin))}
        </Card>
      ) : (
        years.map((year, at) => (
          <Card
            key={at}
            as="section"
            class="cell-12 report-year"
            title={year.year}
            titleId={`year-${year.year}`}
            subtitle={year.result === null ? undefined : <LengthStages words={yearStages(year)} />}
            controls={
              year.result !== null && (
                <>
                  <p class="report-year-result">
                    <SignedPair cents={year.result.cents} ratio={year.result.ratio} />
                  </p>
                  {year.change !== null && (
                    <dl class="report-year-totals">
                      <div>
                        <dt>Net invested</dt>
                        <dd>
                          <Amount cents={year.change.invested} signed />
                        </dd>
                      </div>
                      <div>
                        <dt>{whole ? "Change in portfolio value" : "Change in fund value"}</dt>
                        <dd>
                          <Amount cents={year.change.value} signed />
                        </dd>
                      </div>
                    </dl>
                  )}
                </>
              )
            }
          >
            {columns}
            {listOf(year.rows)}
          </Card>
        ))
      )}
      <Card as="section" class="cell-12" title="About these reports" titleId="about-reports">
        <CardDialog summary="Amount and percentage">
          <p>Largest amount is the fund with the largest gain or loss in euros that month.</p>
          <p>
            Largest percentage is the fund whose own gain or loss was the largest percentage, however much you hold of
            it.
          </p>
          <p>Where one fund is both, it says only Largest.</p>
        </CardDialog>
        <CardDialog summary="How the marks work">
          <MarksLegend latestInProgress={rows.at(-1)?.open === true} />
        </CardDialog>
      </Card>
    </section>
  );
}
