// Draws the Portfolio mockup (variant D) as one SVG from the invented history. Each card sits in its own positioned group,
// so a card can be moved without touching the others.

import { VIEW, FONT, PAGE, Svg } from "./mockup-svg.ts";
import { drawAboutCard, drawTabBar } from "./portfolio-mockup-about.ts";
import { drawValueOfEachFundCard } from "./portfolio-mockup-fund-value.ts";
import { drawGainCard } from "./portfolio-mockup-gain.ts";
import { drawHoldingsCard } from "./portfolio-mockup-holdings.ts";
import { drawPerformanceCard } from "./portfolio-mockup-performance.ts";
import { drawReturnsCard } from "./portfolio-mockup-returns.ts";
import { drawFundValueCard, drawHeader, drawSectionBar } from "./portfolio-mockup-top.ts";

export interface MockupOptions {
  /** Draw the Monthly change in gain card with November selected, a month with losing funds. */
  readonly november?: boolean;
  /** Cut the picture to this band of page coordinates instead of the whole page. */
  readonly crop?: { readonly y: number; readonly height: number };
}

const DEFS = [
  '<pattern id="hatch" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="28" stroke="#ffffff" stroke-opacity="0.2" stroke-width="2"/></pattern>',
  '<linearGradient id="hero-top-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.13"/><stop offset="0.13" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>',
  '<radialGradient id="hero-grad" cx="1" cy="0" r="1.414"><stop offset="0" stop-color="#f6f6f7" stop-opacity="0.085"/><stop offset="0.8" stop-color="#f6f6f7" stop-opacity="0"/><stop offset="1" stop-color="#f6f6f7" stop-opacity="0"/></radialGradient>',
  '<linearGradient id="btn-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f3137"/><stop offset="1" stop-color="#24262b"/></linearGradient>',
  '<linearGradient id="btn-hi-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c4d54"/><stop offset="1" stop-color="#3d3e44"/></linearGradient>',
  '<linearGradient id="hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b8def" stop-opacity="0.26"/><stop offset="1" stop-color="#5b8def" stop-opacity="0.02"/></linearGradient>',
  '<clipPath id="heat-clip"><rect x="185" y="12850" width="911" height="300"/></clipPath>',
];

/**
 * Cards were first drawn in one tall layout and moved into page order afterwards. The groups below keep that history:
 * each `translate` is the distance a card moved, so the coordinates inside a card still match the original screenshot.
 */
export function buildPortfolioMockup({ november = false, crop }: MockupOptions = {}): string {
  const svg = new Svg();
  const top = crop?.y ?? VIEW.y;
  const height = crop?.height ?? VIEW.height;
  svg.add(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(VIEW.width)}" height="${String(height)}" viewBox="${String(VIEW.x)} ${String(top)} ${String(VIEW.width)} ${String(height)}" font-family="${FONT}">`,
  );
  svg.add("<defs>");
  DEFS.forEach((definition) => {
    svg.add(definition);
  });
  svg.add("</defs>");
  svg.rect(100, 77, 1080, 8480, 0, { fill: PAGE, extra: 'id="background"' });
  drawHeader(svg);
  svg.open("content", "translate(0,-28)");
  drawFundValueCard(svg);
  drawSectionBar(svg);
  svg.open("below-kpi", "translate(0,-172)");
  drawPerformanceCard(svg);
  for (const [id, shift] of [
    ["after-performance", -573],
    ["after-jump", -570],
  ] as const)
    svg.open(id, `translate(0,${String(shift)})`);
  drawHoldingsCard(svg);
  for (const [id, shift] of [
    ["after-holdings", -1123],
    ["after-allocation", -1310],
    ["after-moved", -790],
    ["after-about", -780],
  ] as const)
    svg.open(id, `translate(0,${String(shift)})`);
  svg.open("fund-position", "translate(0,-1542)");
  drawValueOfEachFundCard(svg);
  svg.close();
  svg.open("gain-position", "translate(0,964)");
  drawGainCard(svg, november);
  svg.close();
  svg.open("returns-position", "translate(0,-446)");
  drawReturnsCard(svg);
  svg.close();
  svg.open("about-position", "translate(0,4322)");
  drawAboutCard(svg);
  svg.close();
  // The eight groups opened above the cards.
  for (let level = 0; level < 8; level++) svg.close();
  drawTabBar(svg);
  svg.add("</svg>");
  return svg.toString();
}
