import type { JSX, RefObject } from "preact";
import { pageStep } from "./inspection/page-step";

/** The recorded-observation slider and its keyboard navigation, shared by every chart that is read by pointing. */
export function ChartDateControl(props: {
  readonly id: string;
  readonly title: string;
  /** What one step of the slider is: a recorded observation date (the default) or a month. */
  readonly step?: "date" | "month";
  readonly input: RefObject<HTMLInputElement | null>;
  readonly times: readonly number[];
  readonly activeTime: number | undefined;
  readonly valueText: string;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
  readonly onSelect: (time: number | null) => void;
  readonly pageTarget?: (time: number, direction: 1 | -1) => number;
}): JSX.Element {
  const months = props.step === "month";
  return (
    <label class="chart-date-control">
      <span>{months ? "Explore months" : "Explore dates"}</span>
      <input
        ref={props.input}
        type="range"
        min={0}
        max={Math.max(0, props.times.length - 1)}
        step={1}
        value={Math.max(0, props.times.indexOf(props.activeTime ?? 0))}
        disabled={props.times.length < 2}
        aria-label={`${props.title}: ${months ? "month" : "observation date"}`}
        aria-describedby={`${props.id}-inspection-help`}
        aria-valuetext={props.valueText}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onInput={(event) => {
          props.onSelect(props.times[Number(event.currentTarget.value)] ?? null);
        }}
        onKeyDown={(event) => {
          if (props.pageTarget === undefined || props.activeTime === undefined) return;
          if (event.key !== "PageUp" && event.key !== "PageDown") return;
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          const direction = event.key === "PageUp" ? 1 : -1;
          const target = props.pageTarget(props.activeTime, direction);
          const nearest = pageStep(props.times, props.activeTime, direction, target);
          if (nearest !== null) props.onSelect(nearest);
        }}
      />
    </label>
  );
}
