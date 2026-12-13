// The Holdings card of the Portfolio mockup: the share bar and one box per fund.

import { FAINT, FG, FUND_COLOURS, GREEN, LOSS, MUTED, type Svg } from "./mockup-svg.ts";
import { eur, FUND_SERIES, LAST_MONTH, percent, PORTFOLIO_VALUE, round1 } from "./portfolio-mockup-data.ts";

interface HoldingRow {
  readonly nickname: string;
  readonly name: string;
  readonly code: string;
  readonly value: string;
  readonly change: string;
  readonly gain: string;
  readonly invested: string;
  readonly share: number;
}

function holdingRows(): HoldingRow[] {
  const total = PORTFOLIO_VALUE[LAST_MONTH] ?? 0;
  return FUND_SERIES.map((fund) => {
    const value = fund.value[LAST_MONTH] ?? 0;
    const invested = fund.invested[LAST_MONTH] ?? 0;
    return {
      nickname: fund.nickname,
      name: fund.name,
      code: fund.code,
      value: eur(value),
      change: percent((100 * (value - invested)) / invested),
      gain: eur(value - invested, true),
      invested: eur(invested),
      // The bar and the labels use the same two-decimal share.
      share: Number(((100 * value) / total).toFixed(2)),
    };
  });
}

function drawFundBox(svg: Svg, row: HoldingRow, index: number): void {
  const top = 4160 + 300 * index;
  svg.rect(185, top, 911, 268, 20, { stroke: "#2c2d33", width: 1.5 });
  svg.path(
    `M185.75,${String(top + 150)} V${String(top + 20)} Q185.75,${String(top + 0.75)} 205,${String(top + 0.75)} H1076 Q1095.25,${String(top + 0.75)} 1095.25,${String(top + 20)} V${String(top + 150)} Z`,
    { fill: "#212226" },
  );
  svg.text(213, top + 40, row.nickname, 36, FG, 600);
  svg.text(213, top + 82, row.name, 25, FAINT, 400);
  svg.text(213, top + 116, row.code, 25, FAINT, 400);
  svg.text(1068, top + 40, row.value, 38, FG, 600, "end");
  svg.text(1068, top + 86, row.change, 31, row.change.startsWith("+") ? GREEN : LOSS, 500, "end");
  svg.chevron(1062, top + 209, FAINT, 0.8);
  svg.text(213, top + 188, "Gain", 26, FAINT, 400);
  svg.text(213, top + 230, row.gain, 31, row.gain.startsWith("+") ? GREEN : LOSS, 400);
  svg.text(509, top + 188, "Net invested", 26, FAINT, 400);
  svg.text(509, top + 230, row.invested, 31, FG, 400);
  svg.text(805, top + 188, "Share", 26, FAINT, 400);
  svg.rect(805, top + 222, 16, 16, 4, { fill: FUND_COLOURS[index] ?? FG });
  svg.text(805 + 28, top + 230, percent(row.share, false), 31, FG, 400);
}

export function drawHoldingsCard(svg: Svg): void {
  const rows = holdingRows();
  svg.open("holdings");
  svg.card(142, 3930, 996, 1552, "holdings");
  svg.text(185, 4000, "Holdings", 46, FG, 600);
  svg.runs(185, 4062, 30, "start", [
    [`${String(rows.length)} held`, MUTED, 400, 0],
    ["·", "#5d6068", 400, 14],
    ["0 closed", FAINT, 400, 14],
  ]);
  svg.text(822, 4062, "Sort", 30, MUTED, 400, "end");
  svg.text(1034, 4062, "Default order", 30, FG, 500, "end");
  svg.chevron(1064, 4062, FAINT, 0.6, "down");
  // The share bar: one segment per fund, separated by a small gap.
  const gap = 5;
  const available = 911 - gap * (rows.length - 1);
  const shareTotal = rows.reduce((sum, row) => sum + row.share, 0);
  let barX = 185;
  rows.forEach((row, index) => {
    const width = (available * row.share) / shareTotal;
    svg.rect(round1(barX), 4108, round1(width), 14, 7, { fill: FUND_COLOURS[index] ?? FG });
    barX += width + gap;
  });
  rows.forEach((row, index) => {
    drawFundBox(svg, row, index);
  });
  svg.line(185, 5360, 1096, 5360);
  svg.text(185, 5423, "Recent fund history", 33, FG, 400);
  svg.chevron(1064, 5423, FAINT, 0.8, "down");
  svg.close();
}
