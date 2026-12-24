import type { JSX } from "preact";
import { SelectField } from "../../../shared/controls/select-field";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { Icon } from "../../../shared/ui/icons";
import { statementName } from "./months-parts";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Button } from "../../../shared/controls/actions/button";

/**
 * "View one statement" (portfolio-mobile-redesign.md, Month by month): a date picker, Previous, Next and Latest, and
 * where the chosen month sits in the series. Each month is its closing statement, so the count is of months. The statement ring marks the open statement here and above its
 * column in the tables. Dates are short everywhere, as on the Portfolio.
 */
export function StatementPicker(props: {
  readonly dates: readonly IsoDate[];
  /** The month each statement is reported in, in the order of `dates`. */
  readonly labels: readonly (StatementLabel | undefined)[];
  readonly index: number;
  readonly onSelect: (date: IsoDate) => void;
}): JSX.Element {
  const { dates, index } = props;
  const last = dates.length - 1;
  const date = dates[index];
  const select = (position: number) => () => {
    const target = dates[position];
    if (target !== undefined) props.onSelect(target);
  };
  return (
    <section class="card mobile-months statement-picker" aria-labelledby="statement-picker-heading">
      <h2 id="statement-picker-heading" class="card-title">
        View one statement
      </h2>
      <p class="card-subtitle">
        Each month is shown by its last statement. The column of the month you choose is tinted in the table below.
      </p>
      <SelectField
        label="Statement date"
        class="statement-field"
        mark={<span class="statement-ring" aria-hidden="true" />}
        value={date}
        onChange={(value) => {
          props.onSelect(value as IsoDate);
        }}
      >
        {dates
          .map((entry, position) => (
            <option key={entry} value={entry}>
              {statementName(entry, props.labels[position])}
            </option>
          ))
          .reverse()}
      </SelectField>
      <div class="month-actions" role="group" aria-label="Browse statement months">
        <Button class="month-step previous" disabled={index <= 0} onClick={select(index - 1)}>
          <Icon name="back" size={16} />
          Previous
        </Button>
        <Button class="month-step next" disabled={index >= last} onClick={select(index + 1)}>
          Next
          <Icon name="chevron" size={16} />
        </Button>
        <Button disabled={index >= last} onClick={select(last)}>
          Latest
        </Button>
      </div>
      <LiveStatus class="statement-position" quietAtFirst>
        Month {index + 1} of {dates.length}
      </LiveStatus>
    </section>
  );
}
