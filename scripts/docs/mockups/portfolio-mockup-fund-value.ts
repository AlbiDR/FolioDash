// The Value of each fund card of the Portfolio mockup: a legend of nicknames, net invested and value, and one chart.

import { monthX, statementRing, monotonePath } from "./mockup-curves.ts";
import { FAINT, FG, FUND_COLOURS, MUTED, type Svg } from "./mockup-svg.ts";
import { eur, FUND_SERIES, LAST_MONTH, MONTH_COUNT, round1 } from "./portfolio-mockup-data.ts";

const BASELINE = 12273;
const PER_THOUSAND = 13.5;
const DOTTED = 'stroke-dasharray="3 12" stroke-opacity="0.75"';
const fundY = (euros: number): number => round1(BASELINE - (euros / 1000) * PER_THOUSAND);

function drawLegend(svg: Svg): void {
  const origins = [
    [185, 11513],
    [661, 11513],
    [185, 11693],
    [661, 11693],
  ] as const;
  FUND_SERIES.forEach((fund, index) => {
    const [x, y] = origins[index] ?? [0, 0];
    const colour = FUND_COLOURS[index] ?? FG;
    const valueY = y + 98;
    const investedY = y + 50;
    svg.text(x, y, fund.nickname, 30, FG, 500);
    svg.line(x + 2, valueY, x + 42, valueY, { stroke: colour, width: 5, cap: "round" });
    svg.text(x + 58, valueY, eur(fund.value[LAST_MONTH] ?? 0), 38, FG, 600);
    svg.path(`M${String(x + 2)},${String(investedY)} L${String(x + 42)},${String(investedY)}`, {
      stroke: colour,
      width: 3.5,
      extra: 'stroke-dasharray="3 9" stroke-opacity="0.75"',
    });
    svg.text(x + 58, investedY, eur(fund.invested[LAST_MONTH] ?? 0), 28, MUTED, 400);
  });
}

function drawChart(svg: Svg): void {
  svg.open("fund-chart");
  for (let thousand = 5; thousand <= 30; thousand += 5) {
    const y = BASELINE - thousand * PER_THOUSAND;
    svg.line(205, y, 995, y, { stroke: "#2c2e34", width: 1.5, dash: "3 9" });
  }
  svg.line(205, BASELINE, 995, BASELINE, { stroke: "#3a3c42", width: 2 });
  svg.rect(205, 11868, 790, 405, 0, { fill: "url(#hatch)" });
  const held = FUND_SERIES.map((fund) =>
    Array.from({ length: MONTH_COUNT }, (_, month) => month).filter((month) => fund.value[month] !== null),
  );
  FUND_SERIES.forEach((fund, index) => {
    const months = held[index] ?? [];
    const first = months[0] ?? 0;
    const steps: (readonly [number, number])[] = [[monthX(first), fundY(fund.invested[first] ?? 0)]];
    for (const month of months.slice(1)) {
      const before = fund.invested[month - 1] ?? 0;
      const now = fund.invested[month] ?? 0;
      if (now !== before) steps.push([monthX(month), fundY(before)]);
      steps.push([monthX(month), fundY(now)]);
    }
    svg.path(`M${steps.map(([x, y]) => `${String(x)},${String(y)}`).join(" L")}`, {
      stroke: FUND_COLOURS[index] ?? FG,
      width: 3.5,
      extra: DOTTED,
    });
  });
  FUND_SERIES.forEach((fund, index) => {
    const colour = FUND_COLOURS[index] ?? FG;
    const points = (held[index] ?? []).map((month) => [monthX(month), fundY(fund.value[month] ?? 0)] as const);
    svg.path(monotonePath(points), { stroke: colour, width: 5.5 });
    for (const [x, y] of points.slice(0, -1)) statementRing(svg, x, y, colour);
  });
  FUND_SERIES.forEach((fund, index) => {
    svg.circle(monthX(LAST_MONTH), fundY(fund.value[LAST_MONTH] ?? 0), 11, {
      fill: FUND_COLOURS[index] ?? FG,
      stroke: "#1a1b1f",
      width: 3,
    });
  });
  for (let thousand = 0; thousand <= 30; thousand += 5) {
    svg.text(
      1096,
      BASELINE - thousand * PER_THOUSAND,
      thousand === 0 ? "0" : `${String(thousand)}k`,
      29,
      MUTED,
      400,
      "end",
    );
  }
  for (const [label, month] of [
    ["Oct 25", 3],
    ["Jan 26", 6],
    ["Apr 26", 9],
    ["Jul 26", 12],
    ["Oct 26", 15],
  ] as const) {
    svg.line(monthX(month), BASELINE, monthX(month), BASELINE + 12, { stroke: "#4a4c53", width: 2 });
    svg.text(monthX(month), 12325, label, 29, MUTED, 400, "middle");
  }
  svg.close();
}

export function drawValueOfEachFundCard(svg: Svg): void {
  svg.open("value-of-each-fund");
  svg.card(142, 11067, 996, 1148, "fund");
  svg.text(185, 11134, "Value of each fund", 46, FG, 600);
  svg.open("fund-body", "translate(0,-300)");
  drawLegend(svg);
  svg.open("fund-legend-shift", "translate(0,8)");
  drawChart(svg);
  svg.close();
  svg.close();
  svg.open("fund-rows-shift", "translate(0,8)");
  svg.line(185, 12085, 1096, 12085, { stroke: "#2a2c31" });
  svg.text(185, 12148, "Highlight a line", 33, FG, 400);
  svg.chevron(1064, 12148, FAINT, 0.8, "down");
  svg.close();
  svg.close();
}
