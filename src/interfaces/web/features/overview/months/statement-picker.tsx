import type { JSX } from "preact";
import { Field } from "../../../shared/controls/field";
import { formatDateBrief, type IsoDate } from "../../../../../core/values/iso-date";
import { Icon } from "../../../shared/ui/icons";

/**
 * "View one statement" (portfolio-mobile-redesign.md, Month by month): a date picker, Previous, Next and Latest, and
 * where the chosen statement sits in the series. The statement ring marks the open statement here and above its
 * column in the tables. Dates are short everywhere, as on the Portfolio.
 */
export function StatementPicker(props: {
  readonly dates: readonly IsoDate[];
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
        Choose a statement or step through the months. Its column is tinted in the table below.
      </p>
      <Field label="Statement date" class="statement-field">
        {(control) => (
          <span class="statement-select">
            <span class="statement-ring" aria-hidden="true" />
            <select
              {...control}
              value={date}
              onChange={(event) => {
                props.onSelect(event.currentTarget.value as IsoDate);
              }}
            >
              {dates
                .map((entry) => (
                  <option key={entry} value={entry}>
                    {formatDateBrief(entry)}
                  </option>
                ))
                .reverse()}
            </select>
          </span>
        )}
      </Field>
      <div class="month-actions" role="group" aria-label="Browse statement months">
        <button type="button" class="month-step previous" disabled={index <= 0} onClick={select(index - 1)}>
          <Icon name="back" size={16} />
          Previous
        </button>
        <button type="button" class="month-step next" disabled={index >= last} onClick={select(index + 1)}>
          Next
          <Icon name="chevron" size={16} />
        </button>
        <button type="button" disabled={index >= last} onClick={select(last)}>
          Latest
        </button>
      </div>
      <p class="statement-position" role="status" aria-atomic="true">
        Statement {index + 1} of {dates.length}
      </p>
    </section>
  );
}
