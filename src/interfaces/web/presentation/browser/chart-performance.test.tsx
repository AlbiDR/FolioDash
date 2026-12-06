import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { ChartReadout, ChartSeriesLayer } from "../charts/line-chart-parts";
import type { ObservationName } from "../charts/inspection/observation-name";
import { ChartValuesTable } from "../charts/inspection/inspection-details";
import { computeLineChart, type ChartSeries } from "../charts/line-chart-geometry";
import { visibleFormatter } from "../privacy/privacy-choice";
import "../../shared/tokens.css";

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

it("retains the selected and last exact points without mounting hidden dense-history circles", () => {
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
        highlight={null}
      />
    </svg>,
    host,
  );
  const circles = [...host.querySelectorAll("circle")];
  expect(circles).toHaveLength(2);
  for (const circle of circles) {
    const point = geometry.series[0]?.points.find((entry) => entry.time === Number(circle.dataset.time));
    expect(Number(circle.getAttribute("cx"))).toBe(point?.x);
    expect(Number(circle.getAttribute("cy"))).toBe(point?.y);
  }
  expect(host.querySelector("circle.is-active")?.getAttribute("data-time")).toBe("10");
  expect(host.querySelector("circle.is-last")?.getAttribute("data-time")).toBe("59");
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

it("names every observation as a day and a kind, keeps that line, and names table rows the same way", () => {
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
  const readout = (activeTime: number, name: ObservationName | null) => (
    <ChartReadout
      series={plotted.series}
      activeTime={activeTime}
      highlight={null}
      name={name}
      reserveKind={true}
      show={show}
      hidden={false}
      immediate={true}
      formatValue={show}
    />
  );
  const lines = () => [...host.querySelectorAll(".chart-readout-date")].map((line) => line.textContent);
  render(readout(0, { date: "31 January 2026", kind: "January 2026 close" }), host);
  expect(lines()).toEqual(["31 January 2026", "January 2026 close"]);
  render(readout(2, { date: "2 February 2026", kind: "Checkpoint" }), host);
  expect(lines()).toEqual(["2 February 2026", "Checkpoint"]);
  // A chart with kinds keeps the kind's line where an observation has none, so the readout never changes height.
  render(readout(1, { date: "Feb 26", kind: null }), host);
  expect(lines()).toEqual(["Feb 26", "\u00a0"]);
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
