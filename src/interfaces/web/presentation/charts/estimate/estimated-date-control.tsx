import type { JSX, RefObject } from "preact";
import { pageStep } from "../inspection/page-step";
import { ChartDateControl } from "../chart-date-control";

const DAY = 86_400_000;

/** Dates are addressed lazily, so long gaps do not allocate one item per day. */
export function EstimatedDateControl(props: {
  readonly id: string;
  readonly title: string;
  readonly estimated: boolean;
  readonly input: RefObject<HTMLInputElement | null>;
  readonly times: readonly number[];
  /** The chart's own points, which PageUp and PageDown step between; arrows move a day at a time. */
  readonly pageTimes?: readonly number[];
  readonly activeTime: number | undefined;
  readonly valueText: string;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
  readonly onSelect: (time: number | null) => void;
  readonly pageTarget?: (time: number, direction: 1 | -1) => number;
}): JSX.Element {
  if (!props.estimated) return <ChartDateControl {...props} />;
  const first = props.times[0] ?? 0;
  const last = props.times[props.times.length - 1] ?? first;
  return (
    <label class="chart-date-control">
      <span>Explore dates</span>
      <input
        ref={props.input}
        type="range"
        min={0}
        max={Math.max(0, Math.round((last - first) / DAY))}
        step={1}
        value={Math.max(0, Math.round(((props.activeTime ?? first) - first) / DAY))}
        disabled={first === last}
        aria-label={`${props.title}: observation date`}
        aria-describedby={`${props.id}-inspection-help`}
        aria-valuetext={props.valueText}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onInput={(event) => {
          props.onSelect(first + Number(event.currentTarget.value) * DAY);
        }}
        onKeyDown={(event) => {
          if (props.pageTarget === undefined || props.activeTime === undefined) return;
          if (event.key !== "PageUp" && event.key !== "PageDown") return;
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          const direction = event.key === "PageUp" ? 1 : -1;
          const nearest = pageStep(
            props.pageTimes ?? props.times,
            props.activeTime,
            direction,
            props.pageTarget(props.activeTime, direction),
          );
          if (nearest !== null) props.onSelect(nearest);
        }}
      />
    </label>
  );
}

export function dateAtChartPosition(first: number, last: number, left: number, width: number, x: number): number {
  const fraction = Math.max(0, Math.min(1, (x - left) / width));
  return first + Math.round(((last - first) * fraction) / DAY) * DAY;
}
