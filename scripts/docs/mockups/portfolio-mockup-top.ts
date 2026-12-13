// The top of the Portfolio mockup: the header, the Portfolio value card and the section bar.

import { drawIcon } from "./mockup-icons.ts";
import { BORDER, FAINT, FG, HIGH_GREEN, LOSS, MUTED, PANEL, type Svg } from "./mockup-svg.ts";
import {
  eur,
  LAST_MONTH,
  monthGain,
  monthReturn,
  percent,
  PORTFOLIO_INVESTED,
  PORTFOLIO_VALUE,
} from "./portfolio-mockup-data.ts";

export const fundValue = PORTFOLIO_VALUE[LAST_MONTH] ?? 0;
export const netInvested = PORTFOLIO_INVESTED[LAST_MONTH] ?? 0;

export function drawHeader(svg: Svg): void {
  svg.open("header");
  svg.add(
    `<path d="M100,77 H1180 V242 Q1180,282 1140,282 H140 Q100,282 100,242 Z" fill="${PANEL}" stroke="${BORDER}" stroke-width="2.2"/>`,
  );
  const baseline = (180 + 72 * 0.36 - 2).toFixed(1);
  svg.add(`<text x="140" y="${baseline}" font-size="72" font-weight="600" fill="${FG}">Portfolio</text>`);
  const button = { fill: "url(#btn-grad)", stroke: "#2e3035", width: 1.5 };
  svg.rect(650, 124, 112, 112, 28, button);
  svg.highlight(650, 124, 112, 28);
  drawIcon(svg, "refresh", 706, 180, FG, 0.95);
  svg.rect(778, 124, 232, 112, 28, button);
  svg.highlight(778, 124, 232, 28);
  drawIcon(svg, "moon", 834, 180, MUTED, 0.95);
  svg.rect(892, 134, 108, 92, 18, { fill: "url(#btn-hi-grad)", stroke: "#3d3f45", width: 1.2 });
  svg.highlight(892, 134, 108, 18);
  svg.text(946, 181, "Auto", 34, FG, 500, "middle");
  svg.rect(1026, 124, 112, 112, 28, button);
  svg.highlight(1026, 124, 112, 28);
  drawIcon(svg, "eye", 1082, 180, FG, 0.95);
  svg.close();
}

export function drawFundValueCard(svg: Svg): void {
  svg.open("hero");
  svg.rect(142, 354, 996, 869, 44, { fill: "#2b2c31", extra: 'id="hero-bg"' });
  svg.text(185, 435, "Portfolio value", 46, FG, 600);
  svg.text(594, 438, "·  4 Dec 2026  ·  4 funds", 32, FAINT, 400);
  svg.text(185, 535, eur(fundValue), 100, FG, 600);
  svg.text(185, 628, "Net invested", 32, MUTED, 400);
  svg.text(535, 628, eur(netInvested), 36, FG, 500);
  const gain = fundValue - netInvested;
  svg.text(185, 735, "Total gain", 40, FG, 500);
  svg.text(535, 735, eur(gain, true), 52, HIGH_GREEN, 600);
  svg.text(865, 735, percent((100 * gain) / netInvested), 52, HIGH_GREEN, 600);
  svg.line(185, 800, 1096, 800, { stroke: "#6d6f76", width: 2 });
  for (const [cy, label, month] of [
    [856, "Month so far", LAST_MONTH],
    [960, "Last month", LAST_MONTH - 1],
  ] as const) {
    const colour = monthGain(month) >= 0 ? HIGH_GREEN : LOSS;
    svg.text(185, cy, label, 32, MUTED, 400);
    svg.text(535, cy, eur(monthGain(month), true), 36, colour, 500);
    svg.text(865, cy, percent(monthReturn(month)), 36, colour, 500);
  }
  svg.line(185, 908, 1096, 908, { stroke: "#45474d", width: 1.5 });
  svg.rect(185, 1040, 911, 124, 28, { fill: "url(#btn-hi-grad)", stroke: "#3d3f45", width: 1.5 });
  svg.highlight(185, 1040, 911, 28);
  drawIcon(svg, "tray", 520, 1102, FG, 0.95);
  svg.text(560, 1102, "Add statement", 40, FG, 500);
  svg.close();
}

export function drawSectionBar(svg: Svg): void {
  svg.open("section-bar");
  const widths: readonly (readonly [string, number])[] = [
    ["Performance", 170],
    ["Holdings", 120],
    ["Trends", 98],
  ];
  let x = 640 - (widths.reduce((sum, [, width]) => sum + width + 56, 0) + 16 * 3) / 2;
  widths.forEach(([label, width], index) => {
    const w = width + 56;
    if (index === 0) {
      svg.rect(x, 1261, w, 88, 28, { fill: "#2a2c31", stroke: "#3a3c42", width: 1.5 });
      svg.text(x + 28, 1305, label, 31, FG, 500);
    } else {
      svg.rect(x, 1261, w, 88, 28, { stroke: "#33363c", width: 1.5 });
      svg.text(x + 28, 1305, label, 31, MUTED, 400);
    }
    x += w + 16;
  });
  svg.close();
}
