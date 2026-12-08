import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { RangeSelector } from "../../../shared/ui/range-selector";
import { LINE_MODE_OPTIONS, type LineMode } from "../estimate/line-mode";
import "./line-options.css";

/** How many statements one point stands for, offered where a month holds several. Method syntax keeps a narrower id assignable. */
export interface ChartIntervalChoice {
  readonly value: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  onChange(id: string): void;
}

/** The segmented control of the chart period, so a choice about the line reads as part of the chart, not a setting. */
function LineChoice(props: {
  readonly name: string;
  readonly label: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly value: string;
  readonly onChange: (id: string) => void;
}): JSX.Element {
  const [chosen, setChosen] = useState(false);
  return (
    <div class={`line-choice line-${props.name}${chosen ? " chosen" : ""}`}>
      <RangeSelector
        label={props.label}
        options={props.options}
        value={props.value}
        onChange={(id) => {
          setChosen(true);
          props.onChange(id);
        }}
      />
    </div>
  );
}

/**
 * How the line is built, as one group beside the chart's period: first what one point stands for (daily, weekly or
 * monthly, only where a month holds several statements), then how the line crosses the days between points (filled with
 * an illustration, or recorded values only). The order is the same in every layout, down a column beside the readout or
 * across a row under the period. A choice confirms with the period's own pulse once a person makes it; a chart opening
 * on a remembered choice stays still, so the period stays the only selection that greets the page.
 */
export function LineOptions(props: {
  readonly interval?: ChartIntervalChoice | undefined;
  readonly mode?: { readonly value: LineMode; readonly onChange: (mode: LineMode) => void } | undefined;
}): JSX.Element | null {
  const { interval, mode } = props;
  if (interval === undefined && mode === undefined) return null;
  return (
    <div class="line-options" data-count={(interval === undefined ? 0 : 1) + (mode === undefined ? 0 : 1)}>
      {interval !== undefined && (
        <LineChoice
          name="interval"
          label="One point per"
          options={interval.options}
          value={interval.value}
          onChange={(id) => {
            interval.onChange(id);
          }}
        />
      )}
      {mode !== undefined && (
        <LineChoice
          name="mode"
          label="Days between statements"
          options={LINE_MODE_OPTIONS}
          value={mode.value}
          onChange={(id) => {
            mode.onChange(id as LineMode);
          }}
        />
      )}
    </div>
  );
}
