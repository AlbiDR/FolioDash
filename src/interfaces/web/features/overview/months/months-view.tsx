import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { OverviewModel } from "../model/overview-model";
import { CompareMonths } from "./compare-months";
import { MonthFunds } from "./month-funds";
import { StatementCard } from "./statement-card";
import { StatementPicker } from "./statement-picker";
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
  ".month-funds-card .card-subtitle",
];
/** The same of a fund's box. A fund is found by its page, because its place in the list is another when funds come or go. */
const FUND_PARTS = [".holding-isin", ".holding-headline", ".holding-fact > :last-child"];

const monthParts = (model: OverviewModel): readonly string[] => [
  ...MONTH_PARTS,
  ...model.funds.flatMap((fund) =>
    FUND_PARTS.map((part) => `.month-funds-card li:has(> a[href="${CSS.escape(`#fund/${fund.isin}`)}"]) ${part}`),
  ),
];

/**
 * Month by month (portfolio-mobile-redesign.md): the picker, the chosen statement as a value card, its funds as the
 * Portfolio's Holdings boxes, then Compare all months, in the reading order of a phone; on a wide page the picker stands
 * above the statement, the funds beside both, and the comparison runs under them.
 */
export function MonthsView(props: {
  readonly model: OverviewModel;
  readonly corrections?: Corrections | undefined;
}): JSX.Element {
  return (
    <section class="screen months-frame" aria-label="Statements by month">
      <Months key={props.corrections?.workbookId ?? ""} {...props} />
    </section>
  );
}

function Months(props: { readonly model: OverviewModel; readonly corrections?: Corrections | undefined }): JSX.Element {
  const { months } = props.model;
  const dates = months.map((month) => month.date);
  const [selected, setSelected] = useKept<IsoDate | "">("months-statement", "");
  // A deleted statement gives its place to the one after it, or to the one before it where it was the newest.
  const date =
    dates.find((entry) => entry === selected) ??
    (selected === "" ? undefined : dates.find((entry) => entry > selected)) ??
    dates[dates.length - 1];
  const index = dates.findIndex((entry) => entry === date);
  const month = months[index];
  const observation = props.model.dates.indexOf(date as IsoDate);
  const labels = dates.map((entry) => props.model.labels[props.model.dates.indexOf(entry)]);
  // Later comes from the right and earlier from the left, in all three cards together, as a step does in Expenses.
  const surface = useRef<HTMLDivElement>(null);
  const [parts] = useState(() => monthParts(props.model));
  useStepCamera(surface, date ?? "", parts, usePrivacy());
  const { corrections } = props;
  const fix = useFixing(corrections, {
    fallback: ".month-summary .fix-start",
    // The month being looked at stays chosen under its new date.
    onMoved: (from, to) => {
      setSelected((chosen) => (chosen === from ? to : chosen));
    },
  });
  const dialog = corrections !== undefined && <FixDialog corrections={corrections} fix={fix} />;
  return (
    <>
      {month === undefined ? (
        <>
          {corrections !== undefined && (
            <FixResult fix={fix} putBack>
              {fix.deleted === null ? "" : `The statement of ${formatDateLong(fix.deleted)} is deleted.`}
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
          <StatementPicker dates={dates} labels={labels} index={index} onSelect={setSelected} />
          <StatementCard
            month={month}
            label={labels[index]}
            invested={props.model.totals[observation]?.invested ?? null}
            fixing={corrections === undefined ? undefined : fix}
          />
          <MonthFunds funds={props.model.funds} month={month} />
          <CompareMonths model={props.model} index={index} />
        </div>
      )}
      {dialog}
    </>
  );
}
