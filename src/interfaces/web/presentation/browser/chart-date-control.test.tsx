import { createRef, render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ChartDateControl } from "../charts/chart-date-control";

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
/** Three statements: 1, 11 and 31 January. */
const times = [start, start + 10 * DAY, start + 30 * DAY];

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function slider(props: {
  scale?: "observations" | "days";
  activeTime?: number | undefined;
  pageTimes?: readonly number[];
}): {
  input: HTMLInputElement;
  selected: (number | null)[];
} {
  const selected: (number | null)[] = [];
  render(
    <ChartDateControl
      id="t"
      title="Performance"
      input={createRef<HTMLInputElement>()}
      times={times}
      {...(props.scale === undefined ? {} : { scale: props.scale })}
      {...(props.pageTimes === undefined ? {} : { pageTimes: props.pageTimes })}
      activeTime={props.activeTime}
      valueText="reading"
      onFocus={() => undefined}
      onBlur={() => undefined}
      onSelect={(time) => selected.push(time)}
      pageTarget={(time, direction) => time + direction * DAY}
    />,
    host,
  );
  const input = host.querySelector("input");
  if (input === null) throw new Error("The slider is missing");
  return { input, selected };
}

function slideTo(input: HTMLInputElement, position: number): void {
  input.value = String(position);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function press(input: HTMLInputElement, key: string): void {
  input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

it("stops on each recorded observation by default", () => {
  const { input, selected } = slider({ activeTime: times[1] });
  expect([input.max, input.value, input.disabled]).toEqual(["2", "1", false]);
  slideTo(input, 2);
  press(input, "PageDown");
  expect(selected).toEqual([times[2], times[0]]);
});

it("stops on every day between the first and last observation when it reads by day", () => {
  const { input, selected } = slider({ scale: "days", activeTime: start + 15 * DAY, pageTimes: times });
  expect([input.max, input.value]).toEqual(["30", "15"]);
  slideTo(input, 4);
  // PageUp and PageDown still step between the chart's own points, not by day.
  press(input, "PageUp");
  press(input, "PageDown");
  expect(selected).toEqual([start + 4 * DAY, times[2], times[1]]);
});

it("is disabled when there is nowhere to move", () => {
  expect(slider({ scale: "days", activeTime: start }).input.disabled).toBe(false);
  render(null, host);
  const single = (
    <ChartDateControl
      id="t"
      title="Performance"
      scale="days"
      input={createRef<HTMLInputElement>()}
      times={[start]}
      activeTime={start}
      valueText="reading"
      onFocus={() => undefined}
      onBlur={() => undefined}
      onSelect={() => undefined}
    />
  );
  render(single, host);
  expect(host.querySelector("input")?.disabled).toBe(true);
});
