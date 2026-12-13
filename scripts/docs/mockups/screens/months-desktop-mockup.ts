// Month by month at 1440 px, drawn at true pixel size from a capture of the real desktop screen. Today the two wide tables sit
// first and "View one statement" is a long column under them. Here the screen is two columns: the chosen statement on the
// left (picker, Previous, Next, Latest, one card of figures and its funds) and "Compare all months" on the right, with its
// two tables narrowed to five statement columns that scroll sideways. Wording is the app's; figures are invented.

import { BLUE, FAINT, FG, FUND_COLOURS, LOSS, MUTED, type Svg } from "../mockup-svg.ts";
import { eur, FUND_SERIES, LAST_MONTH, monthGain, monthReturn, percent } from "../portfolio-mockup-data.ts";
import {
  amountText,
  currentYear,
  gainTotal,
  invested,
  MONTH_MARKS,
  percentText,
  previousYear,
  range,
  tone,
  value,
} from "./months-page-mockup.ts";
import {
  CONTENT,
  drawFundBoxD,
  drawHeroCardD,
  drawTonalButtonD,
  endDesktop,
  foldRow,
  frame,
  FUND_BOX_H,
  GAP,
  type LedgerRowD,
  panel,
  rule,
  startDesktop,
  TOP,
  X0,
  X1,
} from "./desktop-mockup-kit.ts";
import { shortMonth, statementDate } from "./screen-mockup-kit.ts";

const LEFT_W = 420;
const RIGHT_X = X0 + LEFT_W + GAP;
const RIGHT_W = X1 - RIGHT_X;
const TINT = "#212b3a";
const COLUMNS = 5;

function drawPicker(svg: Svg, y: number, month: number): number {
  svg.open("view-one-statement");
  const h = 292;
  panel(svg, X0, y, LEFT_W, h);
  const x = X0 + 24;
  const w = LEFT_W - 48;
  svg.text(x, y + 40, "View one statement", 18, FG, 600);
  svg.text(x, y + 68, "Choose a statement or step through the months.", 14, MUTED, 400);
  svg.text(x, y + 84, "Its column is tinted in the table beside it.", 14, MUTED, 400);
  svg.text(x, y + 120, "Statement date", 14, MUTED, 400);
  svg.rect(x, y + 132, w, 44, 12, {
    fill: "#202127",
    stroke: "#33363c",
    width: 1,
  });
  // The statement ring, the product's mark for a recorded statement, says which one is open.
  svg.circle(x + 24, y + 154, 4.5, { fill: "#202127", stroke: BLUE, width: 2 });
  svg.text(x + 40, y + 154, statementDate(month), 14, FG, 400);
  svg.chevron(x + w - 20, y + 154, FG, 0.3, "down");
  const bw = (w - 16) / 3;
  const buttons: readonly (readonly [string, boolean])[] = [
    ["Previous", month > 0],
    ["Next", month < LAST_MONTH],
    ["Latest", month < LAST_MONTH],
  ];
  buttons.forEach(([label, enabled], i) => {
    drawTonalButtonD(svg, x + i * (bw + 8), y + 192, bw, 40, label, enabled);
  });
  svg.text(x, y + 264, `Statement ${String(month + 1)} of ${String(LAST_MONTH + 1)}`, 14, MUTED, 400);
  svg.close();
  return y + h;
}

function drawStatement(svg: Svg, y: number, h: number, month: number): void {
  const ytd = currentYear(month);
  const yoy = previousYear(month);
  const row = (label: string, amount: number | null, pct: number | null): LedgerRowD => ({
    label,
    amount: amountText(amount),
    pct: percentText(pct),
    colour: tone(amount),
  });
  const gain = gainTotal(month);
  drawHeroCardD(svg, X0, y, LEFT_W, h, {
    title: "Statement",
    context: `·  ${statementDate(month)}`,
    value: eur(value(month)),
    invested: eur(invested(month)),
    gainLabel: "Total gain",
    gain: {
      amount: eur(gain, true),
      pct: percent((100 * gain) / invested(month)),
      colour: tone(gain),
    },
    rows: [
      row("Month on month", monthGain(month), monthReturn(month)),
      row("Year to date", ytd.amount, ytd.percent),
      row("Year on year", yoy.amount, yoy.percent),
    ],
    disclosure: "Compared with which statements",
  });
}

/** The funds of the chosen statement as the Holdings card's boxes, in a grid that takes the card's width. */
function drawFunds(svg: Svg, y: number, month: number): number {
  svg.open("statement-funds");
  const held = FUND_SERIES.map((fund, index) => ({ fund, index })).filter(({ fund }) => (fund.value[month] ?? 0) > 0);
  const columns = 3;
  const gap = 16;
  const boxW = Math.floor((CONTENT - 48 - gap * (columns - 1)) / columns);
  const rows = Math.ceil(held.length / columns);
  const h = 88 + rows * FUND_BOX_H + (rows - 1) * gap + 24;
  panel(svg, X0, y, CONTENT, h);
  svg.text(X0 + 24, y + 40, "Funds", 18, FG, 600);
  svg.text(X0 + 24, y + 68, `${String(held.length)} held`, 14, MUTED, 400);
  const total = value(month);
  held.forEach(({ fund, index }, i) => {
    const now = fund.value[month] ?? 0;
    const net = fund.invested[month] ?? 0;
    drawFundBoxD(
      svg,
      X0 + 24 + (i % columns) * (boxW + gap),
      y + 88 + Math.floor(i / columns) * (FUND_BOX_H + gap),
      boxW,
      {
        nickname: fund.nickname,
        name: fund.name,
        code: fund.code,
        value: eur(now),
        change: percent((100 * (now - net)) / net),
        gain: eur(now - net, true),
        invested: eur(net),
        share: percent(Number(((100 * now) / total).toFixed(2)), false),
        colour: FUND_COLOURS[index] ?? MUTED,
      },
    );
  });
  svg.close();
  return y + h;
}

/** Where a statement column sits inside the table area. */
interface Grid {
  readonly labelW: number;
  readonly colW: number;
  readonly x: number;
}

function drawHeader(svg: Svg, grid: Grid, y: number, label: string, months: number[], selected: number): void {
  svg.text(grid.x, y, label, 14, FAINT, 400);
  months.forEach((m, i) => {
    const right = grid.x + grid.labelW + (i + 1) * grid.colW - 8;
    if (m === selected) svg.circle(right - 62, y, 4.5, { fill: TINT, stroke: BLUE, width: 2 });
    svg.text(right, y, shortMonth(m), 14, m === selected ? FG : MUTED, m === selected ? 600 : 500, "end");
  });
}

function tint(svg: Svg, grid: Grid, months: number[], selected: number, top: number, h: number): void {
  const i = months.indexOf(selected);
  if (i < 0) return;
  svg.rect(grid.x + grid.labelW + i * grid.colW, top, grid.colW, h, 0, {
    fill: TINT,
  });
}

function portfolioTable(svg: Svg, grid: Grid, y: number, months: number[], selected: number): number {
  const rows: readonly {
    readonly label: readonly [string, string?];
    readonly pair: (m: number) => readonly [number | null, number | null];
  }[] = [
    {
      label: ["Growth from", "investment"],
      pair: (m) => [gainTotal(m), (100 * gainTotal(m)) / invested(m)],
    },
    {
      label: ["Growth from", "previous month"],
      pair: (m) => [monthGain(m), monthReturn(m)],
    },
    {
      label: ["Growth from", "current year"],
      pair: (m) => [currentYear(m).amount, currentYear(m).percent],
    },
    {
      label: ["Growth from", "previous year"],
      pair: (m) => [previousYear(m).amount, previousYear(m).percent],
    },
  ];
  const height = 36 + rows.length * 56;
  tint(svg, grid, months, selected, y, height);
  svg.line(grid.x + grid.labelW, y, grid.x + grid.labelW, y + height, {
    stroke: "#2f3238",
    width: 1,
  });
  svg.text(grid.x, y + 22, "Total portfolio value", 14, MUTED, 400);
  months.forEach((m, i) => {
    svg.text(grid.x + grid.labelW + (i + 1) * grid.colW - 8, y + 22, eur(value(m)), 14, FG, 600, "end");
  });
  rows.forEach((row, r) => {
    const top = y + 36 + r * 56;
    rule(svg, grid.x, top, grid.labelW + COLUMNS * grid.colW);
    svg.text(grid.x, top + 22, row.label[0], 14, FG, 600);
    svg.text(grid.x, top + 40, row.label[1] ?? "", 14, FG, 600);
    months.forEach((m, i) => {
      const right = grid.x + grid.labelW + (i + 1) * grid.colW - 8;
      const [amount, pct] = row.pair(m);
      const isMonthRow = r === 1;
      if (isMonthRow && (m === MONTH_MARKS.best || m === MONTH_MARKS.lowest)) {
        const best = m === MONTH_MARKS.best;
        svg.rect(right - 90, top + 8, 92, 22, 11, best ? { fill: "#1d4a38" } : { stroke: LOSS, width: 1.5 });
      }
      svg.text(right, top + 22, amountText(amount), 14, tone(amount), 500, "end");
      svg.text(right, top + 42, percentText(pct), 14, tone(pct), 400, "end");
    });
  });
  return y + height;
}

function fundTable(svg: Svg, grid: Grid, y: number, months: number[], selected: number): number {
  const height = FUND_SERIES.length * 56;
  tint(svg, grid, months, selected, y, height);
  svg.line(grid.x + grid.labelW, y, grid.x + grid.labelW, y + height, {
    stroke: "#2f3238",
    width: 1,
  });
  FUND_SERIES.forEach((fund, r) => {
    const top = y + r * 56;
    if (r > 0) rule(svg, grid.x, top, grid.labelW + COLUMNS * grid.colW);
    svg.text(grid.x, top + 32, fund.nickname, 14, FG, 600);
    months.forEach((m, i) => {
      const right = grid.x + grid.labelW + (i + 1) * grid.colW - 8;
      const v = fund.value[m] ?? 0;
      const net = fund.invested[m] ?? 0;
      svg.text(right, top + 22, v > 0 ? eur(v) : "-", 14, v > 0 ? FG : FAINT, 500, "end");
      svg.text(right, top + 42, net > 0 ? eur(net) : "-", 14, net > 0 ? MUTED : FAINT, 400, "end");
    });
  });
  return y + height;
}

function drawCompare(svg: Svg, y: number, h: number, selected: number): void {
  svg.open("compare-all-months");
  panel(svg, RIGHT_X, y, RIGHT_W, h);
  const x = RIGHT_X + 24;
  svg.text(x, y + 40, "Compare all months", 18, FG, 600);
  svg.text(
    x,
    y + 68,
    "Scroll inside either table: they move together and open on the newest statement.",
    14,
    MUTED,
    400,
  );
  svg.text(x, y + 84, "The statement chosen on the left is tinted.", 14, MUTED, 400);
  const grid: Grid = {
    x,
    labelW: 150,
    colW: Math.floor((RIGHT_W - 48 - 150) / COLUMNS),
  };
  const months = range(selected - COLUMNS + 1, selected);
  drawHeader(svg, grid, y + 128, "Portfolio", months, selected);
  const afterPortfolio = portfolioTable(svg, grid, y + 144, months, selected);
  drawHeader(svg, grid, afterPortfolio + 40, "Fund", months, selected);
  const afterFunds = fundTable(svg, grid, afterPortfolio + 56, months, selected);
  svg.text(
    x,
    afterFunds + 28,
    "A dash means the figure cannot be calculated from the statements recorded.",
    14,
    FAINT,
    400,
  );
  svg.text(x, afterFunds + 48, "Average growth is not shown yet.", 14, FAINT, 400);
  foldRow(svg, x, afterFunds + 64, RIGHT_W - 48, "How the marks work");
  svg.close();
}

const COMPARE_H = 816;

function render(pageHeight: number, month: number): { markup: string; height: number } {
  const svg = startDesktop(pageHeight);
  const pickerEnd = drawPicker(svg, TOP, month);
  const statementTop = pickerEnd + GAP;
  drawStatement(svg, statementTop, TOP + COMPARE_H - statementTop, month);
  drawCompare(svg, TOP, COMPARE_H, month);
  const bottom = drawFunds(svg, TOP + COMPARE_H + GAP, month);
  const height = bottom + 32;
  frame(svg, height, "Month by month");
  return { markup: endDesktop(svg), height };
}

export function buildMonthsDesktop(month = LAST_MONTH - 1): {
  markup: string;
  height: number;
} {
  return render(render(2000, month).height, month);
}
