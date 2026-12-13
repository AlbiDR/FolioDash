// The line icons of the header, the Add statement button and the tab bar, drawn at 4.5 stroke around their own origin.

import { FG, type Svg } from "./mockup-svg.ts";

export type IconName = "refresh" | "moon" | "eye" | "tray" | "chart" | "receipt" | "list" | "link";

export function drawIcon(svg: Svg, name: IconName, cx: number, cy: number, colour = FG, scale = 1): void {
  svg.add(`<g transform="translate(${String(cx)},${String(cy)}) scale(${String(scale)})" id="icon-${name}">`);
  const stroke = { stroke: colour, width: 4.5 };
  switch (name) {
    case "refresh":
      svg.path("M20,-9 A24,24 0 1 0 22,10", stroke);
      svg.path("M22,-25 L20,-9 L4,-13", stroke);
      break;
    case "moon":
      svg.path("M18,12 A22,22 0 1 1 -2,-20 A17,17 0 0 0 18,12 Z", { fill: colour });
      break;
    case "eye":
      svg.path("M-34,0 Q0,-34 34,0 Q0,34 -34,0 Z", stroke);
      svg.circle(0, 0, 9.5, stroke);
      break;
    case "tray":
      svg.path("M0,-24 L0,10", stroke);
      svg.path("M-14,-4 L0,10 L14,-4", stroke);
      svg.path("M-24,20 L24,20", stroke);
      break;
    case "chart":
      svg.path("M-26,-26 L-26,26 L26,26", stroke);
      svg.path("M-14,10 L-2,-5 L8,6 L24,-14", stroke);
      break;
    case "receipt":
      svg.rect(-20, -27, 40, 54, 7, stroke);
      svg.path("M-10,-12 L10,-12 M-10,0 L10,0", { stroke: colour, width: 4 });
      svg.path("M-10,12 L-4,12", { stroke: colour, width: 4 });
      break;
    case "list":
      for (const y of [-18, 0, 18]) {
        svg.circle(-25, y, 3.4, { fill: colour });
        svg.path(`M-14,${String(y)} L26,${String(y)}`, stroke);
      }
      break;
    case "link":
      svg.rect(-31, -12, 36, 24, 12, { ...stroke, extra: 'transform="rotate(-45)"' });
      svg.rect(-5, -12, 36, 24, 12, { ...stroke, extra: 'transform="rotate(-45)"' });
      break;
  }
  svg.close();
}
