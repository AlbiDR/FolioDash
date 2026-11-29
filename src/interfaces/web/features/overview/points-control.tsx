import type { JSX } from "preact";
import { GRANULARITIES, type Granularity } from "./model/chart/chart-points";

/**
 * How many statements one chart point stands for. A native select, so the platform supplies the picker, and it
 * appears only for a history with several statements in a month. Its choice lasts until the chart period changes.
 */
export function PointsControl(props: {
  readonly value: Granularity;
  readonly onChange: (value: Granularity) => void;
}): JSX.Element {
  return (
    <label class="points-control">
      <span>Points</span>
      <select
        value={props.value}
        onChange={(event) => {
          props.onChange(event.currentTarget.value as Granularity);
        }}
      >
        {GRANULARITIES.map((option) => (
          <option key={option.id} value={option.id}>
            {option.id === "day" ? "Every statement" : `Last of each ${option.label.toLowerCase()}`}
          </option>
        ))}
      </select>
    </label>
  );
}
