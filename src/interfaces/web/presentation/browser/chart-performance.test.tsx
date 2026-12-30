import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { ChartReadout, ChartSeriesLayer } from "../charts/line-chart-parts";
import type { ObservationName } from "../charts/inspection/observation-name";
import { ChartInspectionDetails, ChartValuesTable } from "../charts/inspection/inspection-details";
import { computeLineChart, type ChartSeries } from "../charts/line-chart-geometry";
import { visibleFormatter } from "../privacy/privacy-choice";
import "../../shared/tokens.css";
import "../../app/styles/dialogs.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const series: ChartSeries[] = [
  { id: "value", label: "Value", points: Array.from({ length: 60 }, (_, i) => ({ time: i, value: 100 + i })) },
];
const geometry = computeLineChart(series, {
  width: 400,
  height: 200,
  margin: { top: 10, right: 10, bottom: 10, left: 10 },
  includeZero: false,
});

it("retains the first, the selected and the last exact points without mounting hidden dense-history circles", () => {
  render(
    <svg>
      <ChartSeriesLayer
        id="test"
        plot={geometry.plot}
        series={geometry.series}
        activeTime={10}
        lastTime={59}
        fillFirst={false}
        hidden={false}
        picked={new Set()}
      />
    </svg>,
    host,
  );
  const circles = [...host.querySelectorAll("circle")];
  expect(circles).toHaveLength(3);
  expect(circles.filter((circle) => circle.dataset.first === "value")).toHaveLength(1);
  for (const circle of circles) {
    const [first] = geometry.series[0]?.points ?? [];
    const own = geometry.series[0]?.points.find((entry) => entry.time === Number(circle.dataset.time));
    const point = circle.dataset.first === undefined ? own : first;
    expect(Number(circle.getAttribute("cx"))).toBe(point?.x);
    expect(Number(circle.getAttribute("cy"))).toBe(point?.y);
  }
  expect(host.querySelector("circle.is-active")?.getAttribute("data-time")).toBe("10");
  expect(host.querySelector("circle.is-last")?.getAttribute("data-time")).toBe("59");
});

it("rings no point where nothing is held, even while it is read, but keeps the last one", () => {
  render(
    <svg>
      <ChartSeriesLayer
        id="test"
        plot={geometry.plot}
        series={geometry.series}
        activeTime={20}
        lastTime={59}
        fillFirst={false}
        hidden={false}
        picked={new Set()}
        rings="always"
        idleAt={(time) => time >= 10 && time <= 30}
      />
    </svg>,
    host,
  );
  const times = [...host.querySelectorAll("circle")].map((circle) => Number(circle.dataset.time));
  expect(times).toContain(9);
  expect(times).toContain(31);
  expect(times).toContain(59);
  expect(times.some((time) => time >= 10 && time <= 30)).toBe(false);
  expect(host.querySelector("circle.is-active")).toBeNull();
});

it("does not rebuild a stable values table on re-render, but updates immediately for privacy or new data", () => {
  const date = vi.fn((time: number): ObservationName => ({ date: `Date ${String(time)}`, kind: null }));
  const times = [0, 1];
  const format = (value: number) => `${String(value)} EUR`;
  const show = visibleFormatter(false, format);
  const table = (shown: (value: number) => string, selected: readonly ChartSeries[] = series) => (
    <ChartValuesTable id="t" title="Values" series={selected} times={times} nameObservation={date} show={shown} />
  );
  render(table(show), host);
  expect(host.textContent).toContain("100 EUR");
  const calls = date.mock.calls.length;
  render(table(show), host);
  expect(date).toHaveBeenCalledTimes(calls);
  render(table(visibleFormatter(true, format)), host);
  expect(host.textContent).not.toContain("100 EUR");
  expect(host.textContent).toContain("•••• EUR");
  render(table(show, [{ id: "value", label: "Value", points: [{ time: 0, value: 250 }] }]), host);
  expect(host.textContent).toContain("250 EUR");
});

it("reads the figures without a date, and names table rows as a day and a kind", () => {
  const history: ChartSeries[] = [
    {
      id: "value",
      label: "Value",
      points: [
        { time: 0, value: 100, role: "close" },
        { time: 1, value: null },
      ],
    },
    { id: "check", label: "Check", markers: true, points: [{ time: 2, value: 120 }] },
  ];
  const plotted = computeLineChart(history, {
    width: 400,
    height: 200,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    includeZero: false,
  });
  const show = (value: number) => String(value);
  // The figures carry values only: the latest statement's date is on the Portfolio value card and the date pill names any
  // other (portfolio-mobile-redesign.md, Performance).
  render(
    <ChartReadout
      series={plotted.series}
      activeTime={0}
      picked={new Set()}
      show={show}
      hidden={false}
      formatValue={show}
    />,
    host,
  );
  expect(host.querySelector(".chart-readout-date")).toBeNull();
  expect([...host.querySelectorAll(".chart-readout-value")].map((value) => value.textContent)).toContain("100");
  // The values table names its rows the same way, so a row reads as the popups do.
  const names: Record<number, ObservationName> = {
    0: { date: "31 January 2026", kind: "January 2026 close" },
    2: { date: "2 February 2026", kind: "Checkpoint" },
  };
  render(
    <ChartValuesTable
      id="t"
      title="Values"
      series={history}
      times={[0, 2]}
      nameObservation={(time) => names[time] ?? { date: "", kind: null }}
      show={show}
    />,
    host,
  );
  const rows = [...host.querySelectorAll("tbody th")].map((cell) => [...cell.children].map((line) => line.textContent));
  expect(rows).toEqual([
    ["31 January 2026", "January 2026 close"],
    ["2 February 2026", "Checkpoint"],
  ]);
});

const details = () => (
  <ChartInspectionDetails
    id="t"
    title="Values"
    series={series}
    times={[0, 1, 2]}
    nameObservation={(time) => ({ date: `Date ${String(time)}`, kind: null })}
    show={String}
  />
);

it("builds the chart details only for a row that is pressed, and keeps them once built", async () => {
  render(details(), host);
  expect(host.querySelector(".chart-values")).toBeNull();
  expect(host.querySelector(".chart-tools")).toBeNull();
  const row = host.querySelector(".card-dialog > button") as HTMLButtonElement;
  row.click();
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".chart-values tbody tr")).toHaveLength(3);
  });
  const dialog = host.querySelector("dialog") as HTMLDialogElement;
  expect(dialog.matches(":modal")).toBe(true);
  expect(host.querySelector(".chart-tools")).not.toBeNull();
  (host.querySelector(".detail-dialog-close") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(dialog.open).toBe(false);
  });
  expect(host.querySelectorAll(".chart-values tbody tr")).toHaveLength(3);
});

it("opens the chart details by keyboard, and returns focus to the row when they close", async () => {
  render(details(), host);
  const row = host.querySelector(".card-dialog > button") as HTMLButtonElement;
  row.focus();
  await userEvent.keyboard("{Enter}");
  const dialog = host.querySelector("dialog") as HTMLDialogElement;
  await vi.waitFor(() => {
    expect(dialog.open).toBe(true);
  });
  expect(host.querySelector(".chart-values")).not.toBeNull();
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => {
    expect(dialog.open).toBe(false);
  });
  expect(document.activeElement).toBe(row);
});

it("brings the checkpoints in with the page, and not once more when the period changes", () => {
  const draw = (times: readonly number[]): readonly boolean[] => {
    const plotted = computeLineChart(
      [{ id: "check", label: "Check", markers: true, points: times.map((time) => ({ time, value: 100 + time })) }],
      { width: 400, height: 200, margin: { top: 10, right: 10, bottom: 10, left: 10 }, includeZero: false },
    );
    render(
      <svg>
        <ChartSeriesLayer
          id="test"
          plot={plotted.plot}
          series={plotted.series}
          activeTime={undefined}
          lastTime={9}
          fillFirst={false}
          hidden={false}
          picked={new Set()}
        />
      </svg>,
      host,
    );
    return [...host.querySelectorAll(".checkpoint-marker")].map((mark) => mark.matches(".motion-marker-arrive"));
  };
  expect(draw([1, 5, 9])).toEqual([true, true, true]);
  expect(draw([5, 9])).toEqual([false, false]);
  expect(draw([1, 5, 9])).toEqual([false, false, false]);
});
