import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { RangeSelector } from "../../../shared/ui/range-selector";
import "./line-mode.css";

/** How a value line crosses the days between statements: filled with an illustration, or joining recorded values only. */
export type LineMode = "filled" | "recorded";

export const LINE_MODES: readonly LineMode[] = ["filled", "recorded"];

const OPTIONS: readonly { readonly id: LineMode; readonly label: string }[] = [
  { id: "filled", label: "Filled" },
  { id: "recorded", label: "Recorded" },
];

/**
 * The same segmented control as the chart period, so the choice reads as part of the chart, not a setting. Its choice
 * confirms with the period's own pulse once a person makes it; a chart opening on a remembered choice stays still, so
 * the period stays the only selection that greets the page.
 */
export function LineModeControl(props: {
  readonly value: LineMode;
  readonly onChange: (mode: LineMode) => void;
}): JSX.Element {
  const [chosen, setChosen] = useState(false);
  return (
    <div class={`line-mode${chosen ? " chosen" : ""}`}>
      <RangeSelector
        label="Days between statements"
        options={OPTIONS}
        value={props.value}
        onChange={(mode) => {
          setChosen(true);
          props.onChange(mode);
        }}
      />
    </div>
  );
}
