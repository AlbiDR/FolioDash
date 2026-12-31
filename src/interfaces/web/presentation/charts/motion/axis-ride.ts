import { type ChartView, placedIn } from "./chart-view";

/** The groups of a chart's two axes. */
export interface AxisPair {
  readonly value: SVGGElement | null;
  readonly time: SVGGElement | null;
}

/** One label with its guide, of the axes now drawn or of those before. */
interface Rider {
  readonly node: SVGGraphicsElement;
  readonly axis: "value" | "time";
  /** The value or the time it names. */
  readonly names: number;
  /** Where it stands at rest, in units along its axis. */
  readonly rest: number;
  /**
   * How far it stands beside what it names when the change begins and when it ends: the first and the last date are
   * moved inward so that they are not cut off. It goes from one to the other, so no label jumps at either end.
   */
  readonly aside: readonly [from: number, to: number];
  /** Half the room its words take along the axis. */
  readonly half: number;
  /** How strong it was when the change began. */
  readonly from: number;
  readonly to: number;
  /** A line at the foot of the plot that the other period has under another value: it stays there. */
  readonly foot: boolean;
}

/** What a chart whose dates are not times says of its date axis. */
export interface DatePlaces {
  /** The time in the view that a label's key names. */
  readonly names: (key: string) => number;
  /** The room after the plot in which a label may still stand. */
  readonly room: number;
}

export interface AxisRide {
  /** Puts every label where `view` has what it names. `share` is how far the change is, from 0 to 1. */
  at(view: ChartView, share: number): void;
  /** Takes the labels of the period before away at once: they may show an amount that is now hidden. */
  dropGhosts(): void;
  end(): void;
}

/** How far past the edge of the plot a label's place is when the label, which waits at the edge, is gone. */
const GONE = 24;

const ITEMS = { value: ":scope > [data-tick]", time: ":scope > [data-axis-key]" } as const;

const keyOf = (node: Element): string => node.getAttribute("data-tick") ?? node.getAttribute("data-axis-key") ?? "";
const restOf = (node: Element): number => Number(node.getAttribute("data-y") ?? node.getAttribute("x"));
/** Where a label stands on the screen, also halfway through a change. */
function standsAt(node: Element, axis: "value" | "time"): number {
  const part = axis === "value" ? node.firstElementChild : node;
  const [x = 0, y = 0] = (part?.getAttribute("transform")?.match(/-?[\d.]+/g) ?? []).map(Number);
  return restOf(node) + (axis === "value" ? y : x);
}
const strengthOf = (node: Element): number => Number(node.getAttribute("data-strength") ?? 1);
const baselineIn = (node: Element): Element | null => node.querySelector(".chart-baseline");
const isShown = (node: Element): boolean => node.getAttribute("visibility") !== "hidden";
const clean = (node: Element): void => {
  for (const part of [node, ...node.children])
    for (const name of ["transform", "opacity", "data-strength"]) part.removeAttribute(name);
};

/** The labels as they are drawn now, copied before the next period takes their place. */
export function copyAxes(axes: AxisPair): AxisPair {
  const copy = (group: SVGGElement | null): SVGGElement | null =>
    group === null ? null : (group.cloneNode(true) as SVGGElement);
  return { value: copy(axes.value), time: copy(axes.time) };
}

/**
 * Lets the labels of both axes move with the view. A label both periods have goes on as it is; one that only the old
 * period has leaves in the first half, and one that only the new period has comes in the second, so two never overlap at
 * full strength. A baseline both periods have goes with its value, as the zero line of the bars does; another one is the
 * foot of the plot and stays.
 */
export function rideAxes(
  live: AxisPair,
  before: AxisPair,
  views: { readonly from: ChartView; readonly to: ChartView },
  withValues: boolean,
  dates: DatePlaces = { names: Number, room: 0 },
): AxisRide {
  const namedBy = (node: Element, axis: "value" | "time"): number =>
    axis === "value" ? Number(keyOf(node)) : dates.names(keyOf(node));
  const placed = { from: placedIn(views.from), to: placedIn(views.to) };
  const placeIn = (when: "from" | "to", axis: "value" | "time", names: number): number =>
    axis === "value" ? placed[when].y(names) : placed[when].x(names);
  const ghosts: Element[] = [];
  const riders = (["value", "time"] as const).flatMap((axis): Rider[] => {
    const group = live[axis];
    const old = before[axis];
    if (group === null) return [];
    const items = [...group.querySelectorAll<SVGGraphicsElement>(ITEMS[axis])];
    const olds = old === null ? [] : [...old.querySelectorAll<SVGGraphicsElement>(ITEMS[axis])];
    const asideOf = (node: Element, when: "from" | "to"): number =>
      (when === "from" ? standsAt(node, axis) : restOf(node)) - placeIn(when, axis, namedBy(node, axis));
    const shared = new Map(
      // One that was gone has no place on the screen to go on from.
      olds
        .filter((node) => isShown(node) && strengthOf(node) > 0)
        .map((node) => [
          keyOf(node),
          { strength: strengthOf(node), aside: asideOf(node, "from"), baseline: baselineIn(node) !== null },
        ]),
    );
    const own = new Set(items.filter(isShown).map(keyOf));
    const leaving = (axis === "value" && !withValues ? [] : olds).filter(
      (node) => isShown(node) && !own.has(keyOf(node)) && strengthOf(node) > 0,
    );
    const rider = (node: SVGGraphicsElement, from: number, to: number, aside: Rider["aside"]): Rider => ({
      node,
      axis,
      names: namedBy(node, axis),
      rest: restOf(node),
      aside,
      half: Number(node.getAttribute("data-width") ?? 0) / 2,
      from,
      to,
      foot: baselineIn(node) !== null && shared.get(keyOf(node))?.baseline !== true,
    });
    const going = leaving.map((node) => {
      const from = strengthOf(node);
      const aside = asideOf(node, "from");
      clean(node);
      node.setAttribute("data-ghost", axis);
      node.setAttribute("aria-hidden", "true");
      return rider(node, from, 0, [aside, aside]);
    });
    group.append(...leaving);
    ghosts.push(...leaving);
    const staying = items.filter(isShown).map((node) => {
      const known = shared.get(keyOf(node));
      const aside = asideOf(node, "to");
      return rider(node, known?.strength ?? 0, 1, [known?.aside ?? aside, aside]);
    });
    return [...staying, ...going];
  });
  const strengthAt = ({ from, to }: Rider, share: number): number =>
    to === 0 ? from * Math.max(0, 1 - share * 2) : from + (1 - from) * Math.max(0, share * 2 - 1);
  const dropGhosts = (): void => {
    for (const ghost of ghosts) ghost.remove();
  };
  return {
    at(view, share) {
      const { x, y } = placedIn(view);
      const { plot } = view;
      for (const rider of riders) {
        const { node, axis, names, rest, aside, half, foot } = rider;
        const place = axis === "value" ? y(names) : x(names);
        const [first, last] =
          axis === "value" ? [plot.top, plot.top + plot.height] : [plot.left, plot.left + plot.width + dates.room];
        const own = place + aside[0] + (aside[1] - aside[0]) * share;
        // Its words never leave the plot: the label waits at the edge and fades as what it names goes on.
        const stands = Math.max(first + half, Math.min(last - half, own));
        const strength = strengthAt(rider, share) * Math.max(0, 1 - Math.abs(own - stands) / GONE);
        const by = (stands - rest).toFixed(2);
        const move = axis === "value" ? `translate(0 ${by})` : `translate(${by} 0)`;
        node.setAttribute("data-strength", strength.toFixed(3));
        for (const part of axis === "value" ? node.children : [node]) {
          const stays = foot && part.classList.contains("chart-baseline");
          if (stays && rider.to === 1) continue;
          part.setAttribute("transform", move);
          part.setAttribute("opacity", stays ? "0" : strength.toFixed(3));
        }
      }
    },
    dropGhosts,
    end() {
      dropGhosts();
      for (const { node } of riders) clean(node);
    },
  };
}
