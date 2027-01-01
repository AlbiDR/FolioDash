import type { JSX } from "preact";
import { SelectField } from "../../../shared/controls/select-field";
import { type IsoDate, formatMonthYear } from "../../../../../core/values/iso-date";
import { Icon } from "../../../shared/ui/icons";
import type { OverviewMonth } from "../model/overview-model";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";

/**
 * "View one month" (portfolio-mobile-redesign.md, Month by month): a list of months, Previous, Next and Latest, and where
 * the chosen month sits in the series. The ring marks the open month here and above its column in the tables.
 */
export function MonthPicker(props: {
  readonly months: readonly OverviewMonth[];
  readonly index: number;
  readonly onSelect: (date: IsoDate) => void;
}): JSX.Element {
  const { months, index } = props;
  const last = months.length - 1;
  const select = (position: number) => () => {
    const target = months[position]?.date;
    if (target !== undefined) props.onSelect(target);
  };
  return (
    <Card
      as="section"
      class="mobile-months month-picker"
      title="View one month"
      titleId="month-picker-heading"
      subtitle="Each month is shown on its last day. The column of the month you choose is tinted in the table below."
    >
      <SelectField
        label="Month"
        class="statement-field"
        mark={<span class="statement-ring" aria-hidden="true" />}
        value={months[index]?.date}
        onChange={(value) => {
          props.onSelect(value as IsoDate);
        }}
      >
        {months
          .map(({ date, period }) => (
            <option key={date} value={date}>
              {formatMonthYear(period)}
            </option>
          ))
          .reverse()}
      </SelectField>
      <div class="month-actions" role="group" aria-label="Browse months">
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
        Month {index + 1} of {months.length}
      </LiveStatus>
    </Card>
  );
}
