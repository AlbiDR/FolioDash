import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong, formatMonthYear, monthKey } from "../../../../../core/values/iso-date";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { reportHref, reportsHref, stepTo } from "../../../presentation/links/report-link";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { FixDialog, FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { Card } from "../../../shared/controls/cards/card";
import { RowLink } from "../../../shared/controls/row-link";
import { useStepCamera } from "../../../shared/motion/step/step-camera";
import type { OverviewModel } from "../model/overview-model";
import { MonthFunds } from "./month-funds";
import { MonthSteps } from "./month-steps";
import { NoMonths } from "./no-months";
import { ReportValueCard } from "./report-value-card";
import { WhatChanged } from "./what-changed";
import { usePageRoom } from "../use-page-room";

/** What another month says otherwise. A part that says the same stands still. */
const MONTH_PARTS = [
  ".month-step-word",
  ".month-summary .value-card-context",
  ".month-summary .hero-value",
  ".month-summary .value-ledger-amount",
  ".month-summary .value-ledger-percent",
  ".report-change .month-change-label",
  ".report-change .month-change-amount",
  ".report-from",
  ".report-causes .list-row-title",
  ".report-causes .list-row-detail",
  ".report-causes .list-row-figure",
  ".report-change > :is(.row-link, .report-no-activity)",
  ".month-funds-card .card-title",
  ".month-funds-card .card-subtitle",
];
/** The same of a fund's box. A fund is found by its ISIN, because its place in the list is another when funds come or go. */
const FUND_PARTS = [
  ".holding-isin",
  ".holding-value",
  ".fund-line:not([data-money]) > :not(:first-child)",
  ".fund-line[data-money]",
  ".holding-fact > :last-child",
];

const reportParts = (model: OverviewModel): readonly string[] => [
  ...MONTH_PARTS,
  ...model.funds.flatMap((fund) =>
    FUND_PARTS.map((part) => `.month-funds-card li[data-fund="${CSS.escape(fund.isin)}"] ${part}`),
  ),
];

interface ReportProps {
  readonly model: OverviewModel;
  /** The month the address names, such as `2026-12`. */
  readonly month: string;
  readonly corrections?: Corrections | undefined;
}

/**
 * One month's report (docs/design/ui-system.md, "Reports"): where the month ended, what changed in it, then its funds on
 * the Portfolio's own Holdings card. The months stand in the section bar, so another one is always one press away, and a
 * step moves the figures of all cards together while everything else stays where it was.
 */
export function ReportView(props: ReportProps): JSX.Element {
  // Keyed by what can be changed, so a report of another spreadsheet starts with nothing picked.
  return <Report key={props.corrections?.workbookId ?? ""} {...props} />;
}

function Report({ model, month: key, corrections }: ReportProps): JSX.Element {
  const months = model.now?.months ?? [];
  const { statementMonths } = model;
  const index = months.findIndex(({ period }) => monthKey(period) === key);
  const month = months[index];
  // What can be changed is a saved statement, and a month's is its last one.
  const statement = statementMonths.find(({ period }) => monthKey(period) === key);
  // Later comes from the right and earlier from the left, in all three cards together, as a step does in Expenses.
  const surface = useRef<HTMLElement>(null);
  usePageRoom(surface);
  const [parts] = useState(() => reportParts(model));
  useStepCamera(surface, month?.date ?? "", parts, usePrivacy());
  // A statement moved to a day of another month takes its report along, once the figures know the new day.
  const [moved, setMoved] = useState<IsoDate | null>(null);
  const movedTo = statementMonths.find(({ date }) => date === moved)?.period;
  useEffect(() => {
    if (movedTo === undefined) return;
    setMoved(null);
    if (monthKey(movedTo) !== key) stepTo(reportHref(movedTo));
  }, [movedTo, key]);
  const fix = useFixing(corrections, {
    fallback: ".month-funds-card .fix-start",
    onMoved: (from, to) => {
      if (from === statement?.date) setMoved(to);
    },
  });
  const dialog = corrections !== undefined && <FixDialog corrections={corrections} fix={fix} />;
  if (month === undefined)
    return (
      <section class="screen" aria-label="Report">
        {corrections !== undefined && (
          <FixResult fix={fix} putBack>
            {fix.deleted === null ? "" : `${formatDateLong(fix.deleted)} is deleted.`}
          </FixResult>
        )}
        {months.length === 0 ? (
          <NoMonths />
        ) : (
          <Card
            title="No report for this month"
            subtitle={`Your history has nothing for ${formatMonthYear(`${key}-01` as IsoDate)}.`}
          >
            <RowLink href={reportsHref()}>See every month</RowLink>
          </Card>
        )}
        {dialog}
      </section>
    );
  const open = index === months.length - 1 && model.now?.headline.inProgress === true;
  return (
    <section
      ref={surface}
      class="dash portfolio-dashboard report"
      aria-label={`Report of ${formatMonthYear(month.period)}`}
    >
      <MonthSteps month={month} before={months[index - 1]} after={months[index + 1]} />
      <ReportValueCard month={month} />
      <WhatChanged month={month} funds={model.funds} open={open} />
      <MonthFunds
        funds={model.funds}
        month={month}
        before={months[index - 1]}
        running={open}
        statement={statement}
        fix={corrections === undefined ? undefined : fix}
      />
      {dialog}
    </section>
  );
}
