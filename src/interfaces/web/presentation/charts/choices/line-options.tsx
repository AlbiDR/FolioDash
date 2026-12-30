import type { JSX } from "preact";
import { RangeSelector } from "../../../shared/ui/range-selector";
import type { StagedWords } from "../../../shared/ui/words/length-stages";

/** How many statements one point stands for, offered where a month holds several. Method syntax keeps a narrower id assignable. */
export interface ChartIntervalChoice {
  readonly value: string;
  readonly options: readonly { readonly id: string; readonly label: StagedWords }[];
  onChange(id: string): void;
}

/**
 * The point step: what one point stands for, as Day, Week, Month at the right of the chart's title line, where
 * chart-header.css puts it (D, W, M on the narrowest phones). Offered only where a month holds several statements.
 */
export function PointStep(props: { readonly interval: ChartIntervalChoice }): JSX.Element {
  const { interval } = props;
  return (
    <div class="line-interval">
      <RangeSelector
        label="One point per"
        size="step"
        options={interval.options}
        value={interval.value}
        onChange={(id) => {
          interval.onChange(id);
        }}
      />
    </div>
  );
}
