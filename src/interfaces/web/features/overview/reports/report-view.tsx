import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { OverviewModel, OverviewMonth } from "../model/overview-model";
import { CompareMonths } from "./compare-months";
import { MonthFunds } from "./month-funds";
import { MonthCard } from "./month-card";
import { MonthPicker } from "./month-picker";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { FixDialog, FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { useKept } from "../../../shared/hooks/use-kept";
import { useStepCamera } from "../../../shared/motion/step/step-camera";
import { Icon } from "../../../shared/ui/icons";
import { Card } from "../../../shared/controls/cards/card";
import { ButtonLink } from "../../../shared/controls/actions/button-link";

/** What another month says otherwise. The labels, the names of the funds and the choices are the same in every month. */
const MONTH_PARTS = [
  ".statement-position",
  ".month-summary .value-card-context",
  ".month-summary .hero-value",
  ".month-summary .value-ledger-amount",
  ".month-summary .value-ledger-percent",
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

const monthParts = (model: OverviewModel): readonly string[] => [
  ...MONTH_PARTS,
  ...model.funds.flatMap((fund) =>
    FUND_PARTS.map((part) => `.month-funds-card li[data-fund="${CSS.escape(fund.isin)}"] ${part}`),
  ),
];

/**
 * Month by month (portfolio-mobile-redesign.md): the chosen month as a value card, the picker, its funds as the
 * Portfolio's Holdings boxes, then Compare all months, in the reading order of a phone; on a wide page the month
 * stands above the picker, the funds beside both, and the comparison runs under them.
 */
export function MonthsView(props: {
  readonly model: OverviewModel;
  readonly corrections?: Corrections | undefined;
}): JSX.Element {
  return (
    <section class="screen months-frame" aria-label="Month by month">
      <Months key={props.corrections?.workbookId ?? ""} {...props} />
    </section>
  );
}

/**
 * Which month is open: the one of the day chosen, or else the one whose statement that day is, as after a statement was
 * moved. A day that is gone gives its place to the next, and the newest month is open when nothing was chosen.
 */
function chosenMonth(
  months: readonly OverviewMonth[],
  statementMonths: readonly OverviewMonth[],
  selected: IsoDate | "",
): number {
  const newest = months.length - 1;
  if (selected === "") return newest;
  const day = months.findIndex(({ date }) => date === selected);
  if (day >= 0) return day;
  const period = statementMonths.find(({ date }) => date === selected)?.period;
  const own = months.findIndex((month) => month.period === period);
  if (own >= 0) return own;
  const next = months.findIndex(({ date }) => date > selected);
  return next >= 0 ? next : newest;
}

function Months(props: { readonly model: OverviewModel; readonly corrections?: Corrections | undefined }): JSX.Element {
  const months = props.model.now?.months ?? [];
  const { statementMonths } = props.model;
  const [selected, setSelected] = useKept<IsoDate | "">("months-statement", "");
  const index = chosenMonth(months, statementMonths, selected);
  const month = months[index];
  // What can be changed is a saved statement, and a month's is its last one.
  const statement = statementMonths.find(({ period }) => period === month?.period);
  // Later comes from the right and earlier from the left, in all three cards together, as a step does in Expenses.
  const surface = useRef<HTMLDivElement>(null);
  const [parts] = useState(() => monthParts(props.model));
  useStepCamera(surface, month?.date ?? "", parts, usePrivacy());
  const { corrections } = props;
  const fix = useFixing(corrections, {
    fallback: ".month-funds-card .fix-start",
    // The month being looked at stays chosen under its new date.
    onMoved: (from, to) => {
      if (from === statement?.date) setSelected(to);
    },
  });
  const dialog = corrections !== undefined && <FixDialog corrections={corrections} fix={fix} />;
  return (
    <>
      {month === undefined ? (
        <>
          {corrections !== undefined && (
            <FixResult fix={fix} putBack>
              {fix.deleted === null ? "" : `${formatDateLong(fix.deleted)} is deleted.`}
            </FixResult>
          )}
          <Card class="empty-portfolio">
            <p>No statements have been imported yet.</p>
            <ButtonLink level="primary" href="#import">
              Add your first statement <Icon name="chevron" size={16} />
            </ButtonLink>
          </Card>
        </>
      ) : (
        <div ref={surface} class="months">
          <MonthCard month={month} />
          <MonthPicker months={months} index={index} onSelect={setSelected} />
          <MonthFunds
            funds={props.model.funds}
            month={month}
            before={months[index - 1]}
            running={index === months.length - 1 && props.model.now?.headline.inProgress === true}
            statement={statement}
            fix={corrections === undefined ? undefined : fix}
          />
          <CompareMonths model={props.model} index={index} />
        </div>
      )}
      {dialog}
    </>
  );
}
