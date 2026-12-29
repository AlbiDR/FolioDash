import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { addDays } from "../../../../../core/values/iso-date";
import { DateField, todayOnDevice } from "../../../presentation/date-field";
import { RangeSelector } from "../../../shared/ui/range-selector";
import { ShowWhen } from "../../../shared/ui/show-when";

const DAYS = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "other", label: "Other" },
] as const;

/** The day the values are from. Most are typed on their own day or the one after, so the calendar opens only for another. */
export function StatementDate(props: {
  readonly value: string;
  readonly onDate: (date: string) => void;
  readonly error: string | undefined;
}): JSX.Element {
  const today = todayOnDevice();
  const yesterday = addDays(today, -1);
  const [asked, setAsked] = useState(false);
  // A day that is refused is corrected in the calendar, whichever way it was chosen.
  const other = asked || props.error !== undefined || (props.value !== today && props.value !== yesterday);
  return (
    <div class="statement-date">
      <span class="statement-date-name" aria-hidden="true">
        Statement date
      </span>
      <RangeSelector
        label="Statement date"
        options={DAYS}
        value={other ? "other" : props.value === today ? "today" : "yesterday"}
        onChange={(day) => {
          setAsked(day === "other");
          if (day === "today") props.onDate(today);
          if (day === "yesterday" && yesterday !== null) props.onDate(yesterday);
        }}
      />
      <ShowWhen value={other}>
        <DateField
          id="manual-date"
          label="Statement date"
          labelHidden
          value={props.value}
          onDate={(date) => {
            setAsked(true);
            props.onDate(date);
          }}
          notAfter={today}
          error={props.error}
        />
      </ShowWhen>
    </div>
  );
}
