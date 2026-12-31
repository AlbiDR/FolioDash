import { createMotion, type Motion, timingFrom } from "../../../shared/motion/animate";
import { barReach, barWidthIn, ZERO_GAP } from "../plot/bar-shape";
import { type AxisFlight, type AxisGroups, flyAxes, placeLeaving } from "./camera-axes";
import { cameraViews, type ChartView, isIdentity, mapTo, viewAlong, zoomTime } from "./geometry-morph";

/**
 * The bars as one render draws them. The view counts time in slots, one band wide: slot 0 is the drawing's first month.
 * From the slot `pending` on, the bars stand `gap` farther right.
 */
export interface BarDrawing {
  readonly keys: readonly string[];
  readonly values: readonly number[];
  readonly view: ChartView | null;
  readonly pending: number;
  readonly gap: number;
}

/** What of the chart moves: the live bars, the axes, and the id their clip paths take. */
export interface BarParts {
  readonly svg: SVGSVGElement;
  readonly layer: SVGGElement;
  readonly axes: AxisGroups;
  readonly id: string;
}

/** How many slots a month stands farther on in `next` than in `before`, or null when they share no month. */
export function slotShift(before: readonly string[], next: readonly string[]): number | null {
  const places = new Map(next.map((key, slot) => [key, slot]));
  for (let slot = before.length - 1; slot >= 0; slot -= 1) {
    const place = places.get(before[slot] ?? "");
    if (place !== undefined) return place - slot;
  }
  return null;
}

function shifted(view: ChartView, slots: number): ChartView {
  return { ...view, time: [view.time[0] + slots, view.time[1] + slots] };
}

/** A month's bar: the slot it stands in, what it says, and how much farther right the pending month stands. */
interface Mark {
  readonly slot: number;
  readonly value: number;
  readonly gap: number;
}

/** Where a view draws a bar (bar-shape.ts): its left edge and width, and its foot and length from the zero line. */
function barIn(view: ChartView, { slot, value, gap }: Mark) {
  const { plot, time } = view;
  const band = plot.width / (time[1] - time[0]);
  const width = barWidthIn(band);
  const unit = plot.height / (view.value[1] - view.value[0]);
  return {
    x: plot.left + (slot - time[0]) * band + (band - width) / 2 + gap,
    width,
    foot: plot.top + view.value[1] * unit - (value >= 0 ? ZERO_GAP : -ZERO_GAP),
    length: barReach(Math.abs(value) * unit) - ZERO_GAP,
  };
}

/** The transform that puts a bar drawn in `home` where `view` draws it: its place, its width and its height. */
export function barMatrix(home: ChartView, view: ChartView, mark: Mark): string {
  const from = barIn(home, mark);
  const to = barIn(view, mark);
  const scaleX = to.width / from.width;
  const scaleY = to.length / from.length;
  const translateX = to.x - scaleX * from.x;
  const translateY = to.foot - scaleY * from.foot;
  return `matrix(${[scaleX, 0, 0, scaleY, translateX, translateY].map((value) => value.toFixed(6)).join(", ")})`;
}

/** A bar only the old period had, as it was drawn. */
interface Picture {
  readonly key: string;
  readonly element: SVGGElement;
  readonly slot: number;
  readonly value: number;
  readonly home: ChartView;
}

interface BarFlight {
  readonly lead: Animation;
  readonly views: readonly ChartView[];
  readonly to: ChartView;
  readonly pictures: readonly Picture[];
  readonly axes: AxisFlight | null;
  readonly end: () => void;
}

export interface BarMorphController {
  /** Call in the render that changes the period, while the old one is still on the page: it keeps what will leave. */
  leave(next: readonly string[]): void;
  /** Call after every render with what was drawn and the period it belongs to. */
  settle(drawing: BarDrawing, updateKey: string | undefined, hidden: boolean): void;
  /** Drops the copies of the old value labels at once: they may hold amounts. */
  hide(): void;
  stop(): void;
}

/**
 * Moves a monthly chart from one period to another as a camera does: every bar, those that leave
 * and those that come included, stands on every frame where one drawing on its way between the two periods has it, so the
 * bars never touch, and the zero line, the guides, the labels and the divider ride along on the same clock. A period
 * chosen midway starts from the place on screen. Reduced motion, browsers without the Web Animations API and the first
 * render take the new chart at once.
 */
export function createBarMorph(parts: () => BarParts | null, motion: Motion = createMotion()): BarMorphController {
  let last: { readonly drawing: BarDrawing; readonly key: string | undefined; readonly hidden: boolean } | null = null;
  let left: { readonly bars: ReadonlyMap<string, SVGGElement>; readonly axes: AxisGroups } | null = null;
  let flight: BarFlight | null = null;
  const stop = (): void => {
    flight?.end();
    flight = null;
  };
  const copyOf = (group: SVGGElement | null): SVGGElement | null =>
    group === null ? null : (group.cloneNode(true) as SVGGElement);

  return {
    stop,
    hide() {
      flight?.axes?.dropGhosts();
    },
    leave(next) {
      const now = parts();
      if (now === null || last === null) return;
      const stays = new Set(next);
      const items = now.layer.querySelectorAll<SVGGElement>(".bars-item");
      const bars = new Map<string, SVGGElement>();
      last.drawing.keys.forEach((key, slot) => {
        const item = items[slot];
        if (item !== undefined && !stays.has(key)) bars.set(key, item.cloneNode(true) as SVGGElement);
      });
      left = { bars, axes: { value: copyOf(now.axes.value), time: copyOf(now.axes.time) } };
    },
    settle(drawing, updateKey, hidden) {
      const before = last;
      last = { drawing, key: updateKey, hidden };
      if (before === null || before.key === updateKey) return;
      const old = left;
      left = null;
      const now = parts();
      const running = flight;
      const progress = running?.lead.effect?.getComputedTiming().progress ?? null;
      const axesSeen = running?.axes?.drawn() ?? null;
      stop();
      const slots = slotShift(before.drawing.keys, drawing.keys);
      const to = drawing.view;
      if (now === null || slots === null || to === null || before.drawing.view === null) return;
      const drawn = shifted(before.drawing.view, slots);
      const seen = running === null || progress === null ? null : viewAlong(running.views, running.to, progress);
      const from = seen === null ? drawn : shifted(seen, slots);

      // What was still leaving goes on leaving, unless the new period has its month again.
      const pictures: Picture[] = [
        ...(running?.pictures ?? []).map((picture) => ({
          ...picture,
          slot: picture.slot + slots,
          home: shifted(picture.home, slots),
        })),
        ...[...(old?.bars ?? [])].map(([key, element]) => {
          const place = before.drawing.keys.indexOf(key);
          return { key, element, slot: place + slots, value: before.drawing.values[place] ?? 0, home: drawn };
        }),
      ].filter(({ key }) => !drawing.keys.includes(key));
      if (pictures.length === 0 && isIdentity(mapTo(to, from))) return;

      const { svg, layer, id } = now;
      const views = cameraViews(from, to);
      const usual = timingFrom(getComputedStyle(svg), "--time-arrival", "--ease-morph");
      const timing = { ...usual, duration: usual.duration * zoomTime(from, to) };
      const moving: Element[] = [];
      const play = (element: Element, transformIn: (view: ChartView) => string): Animation | null => {
        moving.push(element);
        return motion.play(
          element,
          views.map((view) => ({ transform: transformIn(view) })),
          timing,
        );
      };
      const mark = (slot: number, value: number): Mark => ({
        slot,
        value,
        gap: drawing.pending >= 0 && slot >= drawing.pending ? drawing.gap : 0,
      });
      const lead = [...layer.querySelectorAll<SVGGElement>(".bars-item")]
        .map((item, slot) => {
          const bar = mark(slot, drawing.values[slot] ?? 0);
          return play(item, (view) => barMatrix(to, view, bar));
        })
        .find((animation) => animation !== null);
      if (lead === undefined) return;

      const ghost = layer.cloneNode(false) as SVGGElement;
      ghost.setAttribute("class", "camera-ghost");
      ghost.setAttribute("pointer-events", "none");
      for (const { element, slot, value, home } of pictures) {
        const bar = mark(slot, value);
        ghost.appendChild(element);
        play(element, (view) => barMatrix(home, view, bar));
      }
      layer.parentNode?.insertBefore(ghost, layer);
      for (const group of [layer, ghost]) group.setAttribute("clip-path", `url(#${id}-plot-clip)`);

      const divider = svg.querySelector(".bars-divider");
      if (divider !== null && drawing.pending >= 0)
        play(divider, (view) => {
          const { scaleX, translateX } = mapTo(to, view);
          const home = to.plot.left + (drawing.pending * to.plot.width) / (to.time[1] - to.time[0]);
          return `translate(${(scaleX * home + translateX - home).toFixed(3)}px, 0px)`;
        });
      const axes = flyAxes({
        motion,
        live: now.axes,
        ghost: old?.axes ?? { value: null, time: null },
        views,
        drawn,
        to,
        id,
        timing,
        seen: axesSeen === null ? null : placeLeaving(axesSeen, (view) => shifted(view, slots)),
        dropValueGhost: before.hidden !== hidden,
      });
      const mine: BarFlight = {
        lead,
        views,
        to,
        pictures,
        axes,
        end() {
          for (const element of moving) motion.stop(element);
          axes?.end();
          ghost.remove();
          layer.removeAttribute("clip-path");
        },
      };
      flight = mine;
      const done = (): void => {
        if (flight === mine) stop();
      };
      lead.finished.then(done, done);
    },
  };
}
