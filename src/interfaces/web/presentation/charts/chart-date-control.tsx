import type { JSX, RefObject } from "preact";
import { pageStep } from "./inspection/page-step";
import { DAY_MILLISECONDS } from "../../../../core/values/iso-date";

/**
 * Where the slider can stop: on each of `times` (the default), or on every day from the first of `times` to the last.
 * Days are addressed lazily, so a long range never allocates one item per day.
 */
export type DateControlScale = "observations" | "days";

/** The date slider and its keyboard navigation, shared by every chart that is read by pointing. */
export function ChartDateControl(props: {
  readonly id: string;
  readonly title: string;
  /** What one step of the slider is: a recorded observation date (the default) or a month. */
  readonly step?: "date" | "month";
  readonly scale?: DateControlScale;
  readonly input: RefObject<HTMLInputElement | null>;
  readonly times: readonly number[];
  /** The points PageUp and PageDown step between; `times` by default. Arrows always move one stop. */
  readonly pageTimes?: readonly number[];
  readonly activeTime: number | undefined;
  readonly valueText: string;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
  readonly onSelect: (time: number | null) => void;
  readonly pageTarget?: (time: number, direction: 1 | -1) => number;
}): JSX.Element {
  const months = props.step === "month";
  const first = props.times[0] ?? 0;
  const days = props.scale === "days";
  const stops = days ? Math.round(((props.times.at(-1) ?? first) - first) / DAY_MILLISECONDS) + 1 : props.times.length;
  const position = (time: number): number =>
    days ? Math.round((time - first) / DAY_MILLISECONDS) : props.times.indexOf(time);
  const timeAt = (index: number): number | null =>
    days ? first + index * DAY_MILLISECONDS : (props.times[index] ?? null);
  return (
    <label class="chart-date-control">
      <span>{months ? "Explore months" : "Explore dates"}</span>
      {/* The slider's help stays in the page; the same words in the chart's details panel exist only once it is opened. */}
      <span id={`${props.id}-inspection-help`} hidden>
        {`Use the slider to explore ${months ? "months" : "dates"}. Escape returns the chart to its default view.`}
      </span>
      <input
        ref={props.input}
        type="range"
        min={0}
        max={Math.max(0, stops - 1)}
        step={1}
        value={Math.max(0, position(props.activeTime ?? first))}
        disabled={stops < 2}
        aria-label={`${props.title}: ${months ? "month" : "observation date"}`}
        aria-describedby={`${props.id}-inspection-help`}
        aria-valuetext={props.valueText}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onInput={(event) => {
          props.onSelect(timeAt(Number(event.currentTarget.value)));
        }}
        onKeyDown={(event) => {
          if (props.pageTarget === undefined || props.activeTime === undefined) return;
          if (event.key !== "PageUp" && event.key !== "PageDown") return;
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          const direction = event.key === "PageUp" ? 1 : -1;
          const target = props.pageTarget(props.activeTime, direction);
          const nearest = pageStep(props.pageTimes ?? props.times, props.activeTime, direction, target);
          if (nearest !== null) props.onSelect(nearest);
        }}
      />
    </label>
  );
}
