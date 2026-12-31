import type { SceneDrawing } from "../motion/use-view-motion";
import { barsPicture } from "../worker/bars-look";
import { type BarMonth, type BarScene, barPath, dividerAt, leavingMonths } from "./bar-drawing";

/** Those of them that have a bar. */
const leavingBarsOf = (before: BarScene, to: BarScene): readonly BarMonth[] =>
  leavingMonths(before, to).filter(({ value }) => value !== null);

function draw(part: Element | null | undefined, name: string, value: string): void {
  if (part != null && part.getAttribute(name) !== value) part.setAttribute(name, value);
}

/** One bar for each month that leaves, made once and kept until another month leaves or the change ends. */
function leavingBars(group: Element, months: readonly BarMonth[]): readonly Element[] {
  const kept = [...group.children];
  if (kept.length === months.length && months.every(({ key }, index) => kept[index]?.getAttribute("data-key") === key))
    return kept;
  const made = months.map(({ key, state, tone }) => {
    const item = document.createElementNS("http://www.w3.org/2000/svg", "g");
    item.setAttribute("class", state);
    item.setAttribute("data-key", key);
    const bar = document.createElementNS("http://www.w3.org/2000/svg", "path");
    bar.setAttribute("class", tone);
    item.append(bar);
    return item;
  });
  group.replaceChildren(...made);
  return made;
}

/**
 * Draws the monthly bars in a view. The root holds the bars of the period (`.bars-now`) and those of the months that
 * leave it (`.bars-leaving`), which go on past the edge of the plot and are gone when the change ends.
 */
export const barDrawing: SceneDrawing<BarScene> = {
  compare(before, to) {
    if (before.history !== to.history) return "apart";
    const same =
      before.months.length === to.months.length &&
      before.months.every(({ key, value }, index) => {
        const other = to.months[index];
        return other?.key === key && other.value === value;
      });
    return same ? "same" : "moves";
  },
  picture: (root, before, to) => barsPicture(root, leavingBarsOf(before, to), to),
  mix: (before, to) => ({ ...to, months: [...to.months, ...leavingMonths(before, to)] }),
  paint(root, to, view, change) {
    const items = root.querySelectorAll(".bars-now > .bars-item");
    to.months.forEach((month, index) => {
      if (month.value !== null) draw(items[index]?.firstElementChild, "d", barPath(view, to, month));
    });
    const leaving = change === null ? [] : leavingBarsOf(change.before, to);
    const group = root.querySelector(".bars-leaving");
    const bars = group === null ? [] : leavingBars(group, leaving);
    leaving.forEach((month, index) => {
      draw(bars[index]?.firstElementChild, "d", barPath(view, to, month));
    });
    const divider = root.ownerSVGElement?.querySelector(".bars-divider");
    const x = String(dividerAt(view, to));
    for (const end of ["x1", "x2"]) draw(divider, end, x);
  },
  dates(before, to) {
    const places = new Map([...before.months, ...to.months].map(({ key, place }) => [key, place + 0.5]));
    return { names: (key) => places.get(key) ?? Number.NaN, room: to.gap };
  },
};
