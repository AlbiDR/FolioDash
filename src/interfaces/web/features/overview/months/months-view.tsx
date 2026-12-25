import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { OverviewModel } from "../model/overview-model";
import { CompareMonths } from "./compare-months";
import { MonthFunds } from "./month-funds";
import { StatementCard } from "./statement-card";
import { StatementPicker } from "./statement-picker";
import { Icon } from "../../../shared/ui/icons";
import { Card } from "../../../shared/controls/cards/card";
import { ButtonLink } from "../../../shared/controls/actions/button-link";

/**
 * Month by month (portfolio-mobile-redesign.md): the picker, the chosen statement as a value card, its funds as the
 * Portfolio's Holdings boxes, then Compare all months, in the reading order of a phone; on a wide page the picker stands
 * above the statement, the funds beside both, and the comparison runs under them.
 */
export function MonthsView(props: { readonly model: OverviewModel }): JSX.Element {
  const { months } = props.model;
  const dates = months.map((month) => month.date);
  const [selected, setSelected] = useState<IsoDate | "">("");
  const date = dates.find((entry) => entry === selected) ?? dates[dates.length - 1];
  const index = dates.findIndex((entry) => entry === date);
  const month = months[index];
  const observation = props.model.dates.indexOf(date as IsoDate);
  const labels = dates.map((entry) => props.model.labels[props.model.dates.indexOf(entry)]);
  return (
    <section class="screen months-frame" aria-label="Statements by month">
      {month === undefined ? (
        <Card class="empty-portfolio">
          <p>No statements have been imported yet.</p>
          <ButtonLink level="primary" href="#import">
            Add your first statement <Icon name="chevron" size={16} />
          </ButtonLink>
        </Card>
      ) : (
        <div class="months">
          <StatementPicker dates={dates} labels={labels} index={index} onSelect={setSelected} />
          <StatementCard
            month={month}
            label={labels[index]}
            invested={props.model.totals[observation]?.invested ?? null}
          />
          <MonthFunds funds={props.model.funds} month={month} />
          <CompareMonths model={props.model} index={index} />
        </div>
      )}
    </section>
  );
}
