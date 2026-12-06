import type { ComponentChildren } from "preact";
import { RangeSelector } from "../../shared/ui/range-selector";

/** The time ranges a chart offers and the one shown. Method syntax keeps a caller's narrower range type assignable. */
export interface ChartRangeChoice {
  readonly value: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  onChange(id: string): void;
}

/**
 * A chart header's controls: the range alone, a further control alone, or both stacked. Every chart with a range gets
 * the same control with the same name from here, in the markup the chart header lays out (chart-header.css).
 */
export function chartControls(range: ChartRangeChoice | undefined, controls: ComponentChildren): ComponentChildren {
  const selector =
    range === undefined ? null : (
      <RangeSelector
        label="Chart time range (charts only)"
        options={range.options}
        value={range.value}
        onChange={(id) => {
          range.onChange(id);
        }}
      />
    );
  if (selector === null) return controls;
  if (controls === undefined) return selector;
  return (
    <div class="chart-control-stack">
      {selector}
      {controls}
    </div>
  );
}
