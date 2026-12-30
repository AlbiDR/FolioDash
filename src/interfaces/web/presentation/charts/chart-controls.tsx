import type { ComponentChildren } from "preact";
import { RangeSelector } from "../../shared/ui/range-selector";
import type { StagedWords } from "../../shared/ui/words/length-stages";

/** The time ranges a chart offers and the one shown. Method syntax keeps a caller's narrower range type assignable. */
export interface ChartRangeChoice {
  readonly value: string;
  readonly options: readonly {
    readonly id: string;
    readonly label: StagedWords;
    readonly minor?: boolean;
  }[];
  onChange(id: string): void;
}

/**
 * The period control in every chart header.
 *
 * A chart header's period. Every chart with a range gets the same control with the same name from here, in the markup
 * the chart header lays out (chart-header.css).
 *
 * @catalogue Charts
 * @instead a chart's own period control
 */
export function chartControls(range: ChartRangeChoice): ComponentChildren {
  return (
    <RangeSelector
      label="Chart time range (charts only)"
      size="range"
      options={range.options}
      value={range.value}
      onChange={(id) => {
        range.onChange(id);
      }}
    />
  );
}
