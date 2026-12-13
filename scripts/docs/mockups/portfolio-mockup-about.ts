// The About this data card and the tab bar of the Portfolio mockup.

import { drawIcon, type IconName } from "./mockup-icons.ts";
import { BORDER, FAINT, FG, MUTED, PANEL, type Svg } from "./mockup-svg.ts";

export function drawAboutCard(svg: Svg): void {
  svg.open("about-this-data");
  svg.card(142, 8736, 996, 563, "about");
  svg.text(185, 8803, "About this data", 46, FG, 600);
  svg.runs(185, 8865, 30, "start", [
    ["18 statements since 15 Jul 2025", MUTED, 400, 0],
    ["·", "#5d6068", 400, 14],
    ["4 funds ever held", MUTED, 400, 14],
  ]);
  svg.line(185, 8925, 1096, 8925);
  svg.text(185, 8988, "Month by month", 33, FG, 400);
  svg.chevron(1068, 8988, FAINT, 0.8);
  svg.line(185, 9051, 1096, 9051);
  svg.text(185, 9114, "Checkpoints", 33, FG, 400);
  svg.chevron(1068, 9114, FAINT, 0.8);
  svg.line(185, 9177, 1096, 9177);
  svg.text(185, 9240, "What the numbers mean", 33, FG, 400);
  svg.chevron(1064, 9240, FAINT, 0.8, "down");
  svg.close();
}

export function drawTabBar(svg: Svg): void {
  svg.open("tab-bar-position", "translate(0,-5108)");
  svg.open("tab-bar");
  svg.rect(100, 13573, 1080, 64, 0, { fill: "#090a0e" });
  svg.add(
    `<path d="M100,13573 V13463 Q100,13423 140,13423 H1140 Q1180,13423 1180,13463 V13573 Z" fill="${PANEL}" stroke="${BORDER}" stroke-width="2.2"/>`,
  );
  svg.rect(121, 13532, 200, 133 - 100, 28, { fill: "#1f2126" });
  svg.add('<rect x="121" y="13432" width="200" height="133" rx="28" fill="#1f2126"/>');
  const tabs: readonly (readonly [IconName, string, number])[] = [
    ["chart", "Portfolio", 221],
    ["receipt", "Expenses", 430],
    ["list", "Activity", 640],
    ["tray", "Import", 849],
    ["link", "Your data", 1059],
  ];
  for (const [icon, label, x] of tabs) {
    const selected = label === "Portfolio";
    drawIcon(svg, icon, x, 13473, selected ? FG : MUTED, 1);
    svg.text(x, 13531, label, 32, selected ? FG : MUTED, selected ? 500 : 400, "middle");
  }
  svg.rect(498, 13601, 284, 11, 5.5, { fill: "#ececee" });
  svg.close();
  svg.close();
}
