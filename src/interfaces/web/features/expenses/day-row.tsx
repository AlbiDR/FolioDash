import type { ComponentChildren, JSX } from "preact";
import { OpenRow } from "../../shared/controls/open-row";
import { StatusTag, type StatusTone } from "../../shared/controls/status-tag";

/**
 * One saved or expected day that opens in the editor: its date, its state under it, its amount and the row's chevron, in
 * the week and in the record alike. On a phone the week lays the same parts out as five tiles (day-rows.css). The day in
 * the editor is `pressed`. It is an OpenRow, so its feedback is the shared one.
 */
export function DayRow(props: {
  /** The day as people read it: "17 November 2026", or a weekday and its number in the week. */
  readonly date: ComponentChildren;
  readonly tone: StatusTone;
  /** The state in words. */
  readonly state: ComponentChildren;
  readonly amount: ComponentChildren;
  readonly pressed?: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
  /** Words for a screen reader after the amount. */
  readonly children?: ComponentChildren;
}): JSX.Element {
  return (
    <OpenRow
      class="day-row"
      disabled={props.disabled}
      onClick={props.onClick}
      {...(props.pressed === undefined ? {} : { pressed: props.pressed })}
    >
      <span class="day-row-label">
        <span class="day-row-date">{props.date}</span>
        <StatusTag class="day-row-state" tone={props.tone}>
          {props.state}
        </StatusTag>
      </span>
      <span class="day-row-amount">{props.amount}</span>
      {props.children}
    </OpenRow>
  );
}
