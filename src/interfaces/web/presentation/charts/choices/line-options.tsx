import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { RangeSelector } from "../../../shared/ui/range-selector";
import "./line-options.css";

/** How many statements one point stands for, offered where a month holds several. Method syntax keeps a narrower id assignable. */
export interface ChartIntervalChoice {
  readonly value: string;
  readonly options: readonly { readonly id: string; readonly label: string; readonly short?: string }[];
  onChange(id: string): void;
}

/** A choice confirms with the period's own pulse once a person makes it; a chart opening on a remembered one stays still. */
function useChosen(): [boolean, () => void] {
  const [chosen, setChosen] = useState(false);
  return [
    chosen,
    () => {
      setChosen(true);
    },
  ];
}

/**
 * The point step (portfolio-mobile-redesign.md, Performance): what one point stands for, as the letters D W M over
 * three dots at the right of the period's row, on the period's own thin line. Offered only where a month holds several
 * statements.
 */
export function PointStep(props: { readonly interval: ChartIntervalChoice }): JSX.Element {
  const [chosen, choose] = useChosen();
  const { interval } = props;
  return (
    <div class={`line-choice line-interval${chosen ? " chosen" : ""}`}>
      <RangeSelector
        label="One point per"
        look="dots"
        options={interval.options}
        value={interval.value}
        onChange={(id) => {
          choose();
          interval.onChange(id);
        }}
      />
    </div>
  );
}
