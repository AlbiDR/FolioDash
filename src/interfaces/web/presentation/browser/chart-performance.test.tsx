import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { ChartReadout, ChartSeriesLayer } from "../charts/line-chart-parts";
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
  const date = vi.fn((time: number) => `Date ${String(time)}`);
  const times = [0, 1];
  const format = (value: number) => `${String(value)} EUR`;
  const show = visibleFormatter(false, format);
  const table = (shown: (value: number) => string, selected: readonly ChartSeries[] = series) => (
    <ChartValuesTable id="t" title="Values" series={selected} times={times} primaryDate={date} show={shown} />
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

it("names a missing statement separately from a value check and exposes recorded roles in the table", () => {
  const history: ChartSeries[] = [
    {
      id: "value",
      label: "Value",
      points: [
        { time: 0, value: 100, role: "close", detail: "Month close: Jan 26" },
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
  const readout = (activeTime: number) => (
    <ChartReadout
      series={plotted.series}
      activeTime={activeTime}
      highlight={null}
      observation={String}
      show={show}
      hidden={false}
      immediate={true}
      formatValue={show}
    />
  );
  render(readout(0), host);
  expect(host.textContent).toContain("Month close: Jan 26");
  render(readout(1), host);
  expect(host.textContent).toContain("No recorded value");
  render(readout(2), host);
  expect(host.textContent).toContain("Value check");
  render(
    <ChartValuesTable id="t" title="Values" series={history} times={[0, 1, 2]} primaryDate={String} show={show} />,
    host,
  );
  expect(host.querySelector("tbody tr")?.textContent).toContain("Month close: Jan 26");
});
