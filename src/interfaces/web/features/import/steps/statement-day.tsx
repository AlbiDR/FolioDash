import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { type IsoDate, parseIsoDate } from "../../../../../core/values/iso-date";
import { DateField, isLateDate, todayOnDevice } from "../../../presentation/date-field";
import { Button } from "../../../shared/controls/actions/button";
import { Notice } from "../../../shared/controls/notice";

/** The day of a statement, taken only when the person presses the button: a date being typed is not an answer yet. */
export function StatementDay(props: {
  readonly id: string;
  /** What is not certain about the day. Without it the day is only being changed. */
  readonly question?: { readonly title: string; readonly message: string } | undefined;
  /** The day shown in the field before the person answers. */
  readonly proposed: string;
  readonly disabled?: boolean | undefined;
  readonly onDay: (date: IsoDate) => void;
}): JSX.Element {
  const [value, setValue] = useState(props.proposed);
  const [refused, setRefused] = useState(false);
  const today = todayOnDevice();
  const date = isLateDate(value, today) ? null : parseIsoDate(value);
  return (
    <form
      noValidate
      class="statement-day"
      onSubmit={(event) => {
        event.preventDefault();
        setRefused(date === null);
        if (date !== null) props.onDay(date);
      }}
    >
      {props.question !== undefined && (
        <Notice tone="warning" role="static" level={4} title={props.question.title}>
          <p>{props.question.message}</p>
        </Notice>
      )}
      <DateField
        id={props.id}
        label="Statement date"
        value={value}
        notAfter={today}
        disabled={props.disabled}
        error={refused && parseIsoDate(value) === null ? "Choose the day its values are from." : undefined}
        onDate={setValue}
      />
      <Button
        type="submit"
        level={props.question === undefined ? "secondary" : "primary"}
        disabled={props.disabled === true}
      >
        Use this date
      </Button>
    </form>
  );
}
