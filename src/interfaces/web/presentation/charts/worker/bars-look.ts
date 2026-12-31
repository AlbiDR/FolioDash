import type { BarMonth, BarScene } from "../plot/bar-drawing";
import { dashOf, glideOf, rgb } from "./look";
import type { BarsPicture } from "./messages";

/** The bars of a group with how they look; the group has an element for each of the months. */
function barsOf(group: Element | null, months: readonly BarMonth[]): BarsPicture["bars"] {
  return months.flatMap(({ place, value }, index) => {
    const bar = group?.children[index]?.firstElementChild;
    if (value === null || bar == null) return [];
    return [{ place, value, fill: rgb(getComputedStyle(bar).fill), opacity: glideOf(bar, "opacity") }];
  });
}

/** What a worker needs to draw the monthly bars on their way. The bars that leave are on the page by then. */
export function barsPicture(root: SVGGElement, leaving: readonly BarMonth[], to: BarScene): BarsPicture {
  const line = root.ownerSVGElement?.querySelector<SVGLineElement>(".bars-divider") ?? null;
  const style = line === null ? null : getComputedStyle(line);
  return {
    kind: "bars",
    to,
    bars: [
      ...barsOf(root.querySelector(".bars-leaving"), leaving),
      ...barsOf(root.querySelector(".bars-now"), to.months),
    ],
    divider:
      line === null || style === null
        ? null
        : {
            top: line.y1.baseVal.value,
            bottom: line.y2.baseVal.value,
            color: rgb(style.stroke),
            width: parseFloat(style.strokeWidth),
            dash: dashOf(style),
          },
  };
}
