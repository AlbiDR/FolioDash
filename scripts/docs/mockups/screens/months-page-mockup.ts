// Month by month on a phone, drawn from a capture of the real screen. Today it opens on two 48-column tables and puts "View
// one statement" under them. Here the single statement comes first (a picker, Previous, Next, Latest, one card of figures and
// the funds), and the same two tables follow as one card with a pinned label column. The wording is the app's. The figures
// come from the invented history in portfolio-mockup-data.ts.

import { BLUE, FAINT, FG, FUND_COLOURS, HIGH_GREEN, LOSS, MUTED, type Svg } from "../mockup-svg.ts";
import {
  compoundedReturn,
  eur,
  FUND_SERIES,
  LAST_MONTH,
  monthGain,
  monthReturn,
  percent,
  PORTFOLIO_INVESTED,
  PORTFOLIO_VALUE,
} from "../portfolio-mockup-data.ts";
import {
  CARD_X,
  CARD_W,
  drawBackHeader,
  drawDisclosure,
  drawLines,
  drawTabs,
  endPage,
  GAP,
  LEFT,
  RIGHT,
  shortMonth,
  startPage,
  statementDate,
  statementDateLong,
  drawFundBox,
  drawHeroCard,
  drawTonalButton,
  type LedgerRow,
} from "./screen-mockup-kit.ts";

export const value = (month: number): number => PORTFOLIO_VALUE[month] ?? 0;
export const invested = (month: number): number => PORTFOLIO_INVESTED[month] ?? 0;
export const gainTotal = (month: number): number => value(month) - invested(month);
export const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export interface Growth {
  readonly amount: number | null;
  readonly percent: number | null;
}

/** The statement a year-to-date figure is measured from: the last statement of the previous year (Dec 2025 is month 5). */
const yearStart = (month: number): number => (month >= 6 ? 5 : 0);
export function currentYear(month: number): Growth {
  const base = yearStart(month);
  if (month === base) return { amount: null, percent: null };
  return {
    amount: gainTotal(month) - gainTotal(base),
    percent: compoundedReturn(range(base + 1, month)),
  };
}
export function previousYear(month: number): Growth {
  if (month < 12) return { amount: null, percent: null };
  return {
    amount: gainTotal(month) - gainTotal(month - 12),
    percent: compoundedReturn(range(month - 11, month)),
  };
}

/** The best and the lowest of the finished months for growth from the previous month, by amount. */
const FINISHED = range(1, LAST_MONTH - 1);
const BEST = FINISHED.reduce((a, b) => (monthGain(b) > monthGain(a) ? b : a));
const LOWEST = FINISHED.reduce((a, b) => (monthGain(b) < monthGain(a) ? b : a));
export const MONTH_MARKS = { best: BEST, lowest: LOWEST } as const;

export const tone = (n: number | null): string => (n === null ? FAINT : n >= 0 ? HIGH_GREEN : LOSS);
export const amountText = (n: number | null): string => (n === null ? "-" : eur(n, true));
export const percentText = (n: number | null): string => (n === null ? "-" : percent(n));

/** The sentence under the figures: which earlier statements each change is measured against. */
export function comparedWith(month: number): string[] {
  const parts: string[] = [];
  if (month > 0) parts.push(`${statementDateLong(month - 1)} (month on month)`);
  if (month !== yearStart(month)) parts.push(`${statementDateLong(yearStart(month))} (year to date)`);
  if (month >= 12) parts.push(`${statementDateLong(month - 12)} (year on year)`);
  return [
    "Compared with the statements dated",
    ...parts.map((part, index) => part + (index < parts.length - 1 ? "," : ".")),
  ];
}

function drawPicker(svg: Svg, top: number, month: number): number {
  svg.open("view-one-statement");
  const height = 666;
  svg.card(CARD_X, top, CARD_W, height, "picker");
  svg.text(LEFT, top + 68, "View one statement", 46, FG, 600);
  drawLines(svg, LEFT, top + 131, [
    "Choose a statement or step through the months.",
    "Its column is tinted in the table below.",
  ]);
  svg.text(LEFT, top + 262, "Statement date", 28, MUTED, 400);
  svg.rect(LEFT, top + 290, RIGHT - LEFT, 108, 26, {
    fill: "#202127",
    stroke: "#33363c",
    width: 2,
  });
  // The statement ring, the product's mark for a recorded statement, says which one is open.
  svg.circle(LEFT + 44, top + 346, 11, { fill: "#202127", stroke: BLUE, width: 4 });
  svg.text(LEFT + 76, top + 346, statementDate(month), 34, FG, 400);
  svg.chevron(RIGHT - 40, top + 346, FG, 0.8, "down");
  const width = (RIGHT - LEFT - 2 * 16) / 3;
  const buttons: readonly (readonly [string, boolean])[] = [
    ["Previous", month > 0],
    ["Next", month < LAST_MONTH],
    ["Latest", month < LAST_MONTH],
  ];
  buttons.forEach(([label, enabled], index) => {
    drawTonalButton(svg, LEFT + index * (width + 16), top + 438, width, 108, label, enabled);
  });
  svg.text(LEFT, top + 616, `Statement ${String(month + 1)} of ${String(LAST_MONTH + 1)}`, 28, MUTED, 400);
  svg.close();
  return top + height;
}

/** The chosen statement in the Portfolio value card of the Portfolio screen: same title line, hero, Net invested and gain row. */
function drawStatement(svg: Svg, top: number, month: number): number {
  const growth = (amount: number | null, pct: number | null): LedgerRow => ({
    label: "",
    amount: amountText(amount),
    pct: percentText(pct),
    colour: tone(amount),
  });
  const ytd = currentYear(month);
  const yoy = previousYear(month);
  const rows: LedgerRow[] = [
    {
      ...growth(monthGain(month), monthReturn(month)),
      label: "Month on month",
    },
    { ...growth(ytd.amount, ytd.percent), label: "Year to date" },
    { ...growth(yoy.amount, yoy.percent), label: "Year on year" },
  ];
  const gain = gainTotal(month);
  return drawHeroCard(svg, top, {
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
    rows,
    disclosure: "Compared with which statements",
  });
}

/** The funds of the chosen statement as the Holdings card's boxes, the same component. */
function drawFunds(svg: Svg, top: number, month: number): number {
  svg.open("statement-funds");
  const held = FUND_SERIES.map((fund, index) => ({ fund, index })).filter(({ fund }) => (fund.value[month] ?? 0) > 0);
  const total = value(month);
  const boxesTop = top + 168;
  const height = 168 + held.length * 300 + 11;
  svg.card(CARD_X, top, CARD_W, height, "funds");
  svg.text(LEFT, top + 68, "Funds", 46, FG, 600);
  svg.text(LEFT, top + 131, `${String(held.length)} held`, 30, MUTED, 400);
  held.forEach(({ fund, index }, i) => {
    const now = fund.value[month] ?? 0;
    const net = fund.invested[month] ?? 0;
    drawFundBox(svg, boxesTop + i * 300, {
      nickname: fund.nickname,
      name: fund.name,
      code: fund.code,
      value: eur(now),
      change: percent((100 * (now - net)) / net),
      gain: eur(now - net, true),
      invested: eur(net),
      share: percent(Number(((100 * now) / total).toFixed(2)), false),
      colour: FUND_COLOURS[index] ?? MUTED,
    });
  });
  svg.close();
  return top + height;
}

const COL_WIDTH = 214;
const START_X = RIGHT - COL_WIDTH * 3;

/** Month headings for the three columns; the chosen month's column is tinted behind the whole table. */
function drawColumns(
  svg: Svg,
  y: number,
  columns: readonly number[],
  month: number,
  tableHeight: number,
  title: string,
): void {
  svg.rect(START_X + COL_WIDTH * columns.indexOf(month), y - 22, COL_WIDTH, tableHeight, 18, { fill: "#212b3a" });
  svg.text(LEFT, y + 18, title, 26, MUTED, 600);
  columns.forEach((m, i) => {
    if (m === month)
      svg.circle(START_X + COL_WIDTH * (i + 1) - 16 - 112, y + 18, 9, { fill: "#212b3a", stroke: BLUE, width: 3.5 });
    svg.text(
      START_X + COL_WIDTH * (i + 1) - 16,
      y + 18,
      shortMonth(m),
      28,
      m === month ? FG : MUTED,
      m === month ? 600 : 500,
      "end",
    );
  });
}

/** Best month: filled; lowest month: outlined, as the legend says. */
function drawMark(svg: Svg, right: number, y: number, month: number): void {
  const mark = month === BEST ? "best" : month === LOWEST ? "lowest" : null;
  if (mark === null) return;
  const w = 206;
  if (mark === "best") svg.rect(right - w + 10, y - 36, w, 56, 28, { fill: "#25382f" });
  else
    svg.rect(right - w + 10, y - 36, w, 56, 28, {
      stroke: "#a94e5c",
      width: 2,
    });
}

type Cell = readonly [main: string, sub: string | null, sign: number | null];
type PortfolioRow = readonly [lines: string[], height: number, pick: (m: number) => Cell];

function drawCompare(svg: Svg, top: number, month: number): number {
  svg.open("compare-all-months");
  const first = Math.max(0, Math.min(month - 1, LAST_MONTH - 2));
  const columns = [first, first + 1, first + 2];
  const growth = (g: Growth): Cell => [amountText(g.amount), percentText(g.percent), g.amount];
  const portfolioRows: readonly PortfolioRow[] = [
    [["Total portfolio", "value"], 100, (m) => [eur(value(m)), null, null]],
    [
      ["Growth from", "investment"],
      140,
      (m) =>
        growth({
          amount: gainTotal(m),
          percent: (100 * gainTotal(m)) / invested(m),
        }),
    ],
    [
      ["Growth from", "previous month"],
      140,
      (m) => growth(m === 0 ? { amount: null, percent: null } : { amount: monthGain(m), percent: monthReturn(m) }),
    ],
    [["Growth from", "current year"], 140, (m) => growth(currentYear(m))],
    [["Growth from", "previous year"], 140, (m) => growth(previousYear(m))],
  ];
  const portfolioHeight = 70 + portfolioRows.reduce((sum, [, h]) => sum + h, 0);
  const fundBlock = 170;
  const fundsHeight = 70 + FUND_SERIES.length * fundBlock;
  const intro = [
    "Scroll inside either table: they move together",
    "and open on the newest statement. The statement",
    "chosen above is tinted.",
  ];
  const note = [
    "A dash means the figure cannot be calculated from",
    "the statements recorded. Average growth is not",
    "shown yet.",
  ];
  const portfolioTop = top + 131 + intro.length * 44 + 56;
  const fundsTop = portfolioTop + portfolioHeight + 56;
  const noteTop = fundsTop + fundsHeight + 30;
  const height = noteTop - top + note.length * 40 + 14 + 122;
  svg.card(CARD_X, top, CARD_W, height, "compare");
  svg.text(LEFT, top + 68, "Compare all months", 46, FG, 600);
  drawLines(svg, LEFT, top + 131, intro);

  drawColumns(svg, portfolioTop, columns, month, portfolioHeight, "Portfolio");
  let y = portfolioTop + 70;
  portfolioRows.forEach(([lines, h, pick]) => {
    svg.line(LEFT, y - 22, RIGHT, y - 22, { stroke: "#2a2c31" });
    lines.forEach((line, i) => {
      svg.text(LEFT, y + 22 + i * 36, line, 27, lines.length === 1 ? FG : MUTED, 400);
    });
    columns.forEach((m, i) => {
      const [main, sub, sign] = pick(m);
      const x = START_X + COL_WIDTH * (i + 1) - 16;
      if (lines[1] === "previous month") drawMark(svg, x, y + 22, m);
      svg.text(x, y + 22, main, 30, sign === null ? FG : tone(sign), 500, "end");
      if (sub !== null) svg.text(x, y + 66, sub, 27, sign === null ? MUTED : tone(sign), 400, "end");
    });
    y += h;
  });

  drawColumns(svg, fundsTop, columns, month, fundsHeight, "Fund");
  y = fundsTop + 70;
  FUND_SERIES.forEach((fund) => {
    svg.line(LEFT, y - 22, RIGHT, y - 22, { stroke: "#2a2c31" });
    svg.text(LEFT, y + 8, fund.nickname, 26, FG, 600);
    svg.text(LEFT, y + 56, "Value", 24, FAINT, 400);
    svg.text(LEFT, y + 120, "Net invested", 24, FAINT, 400);
    columns.forEach((m, i) => {
      const x = START_X + COL_WIDTH * (i + 1) - 16;
      const now = fund.value[m] ?? null;
      const net = fund.invested[m] ?? null;
      svg.text(x, y + 56, now === null ? "-" : eur(now), 30, now === null ? FAINT : FG, 500, "end");
      svg.text(x, y + 120, net === null ? "-" : eur(net), 30, net === null ? FAINT : MUTED, 400, "end");
    });
    y += fundBlock;
  });
  // The pinned label column covers what scrolls under it; a fade says there are earlier months.
  svg.rect(START_X - 24, portfolioTop - 22, 36, portfolioHeight, 0, {
    fill: "url(#fade-left-card)",
  });
  svg.rect(START_X - 24, fundsTop - 22, 36, fundsHeight, 0, {
    fill: "url(#fade-left-card)",
  });
  drawLines(svg, LEFT, noteTop + 20, note, 26, FAINT, 40);
  drawDisclosure(svg, noteTop + note.length * 40 + 14, "How the marks work");
  svg.close();
  return top + height;
}

function render(pageHeight: number, month: number): { markup: string; height: number } {
  const svg = startPage(pageHeight);
  drawBackHeader(svg, "Month by month", { refresh: true });
  let y = drawPicker(svg, 245, month);
  y = drawStatement(svg, y + GAP, month);
  y = drawFunds(svg, y + GAP, month);
  y = drawCompare(svg, y + GAP, month);
  const height = drawTabs(svg, y + GAP);
  return { markup: endPage(svg), height };
}

/** The main picture is the last finished month, where every row has a figure; MONTH_MARKS gives the months that carry a mark. */
export function buildMonthsPage(month = LAST_MONTH - 1): {
  markup: string;
  height: number;
} {
  return render(render(8000, month).height, month);
}
