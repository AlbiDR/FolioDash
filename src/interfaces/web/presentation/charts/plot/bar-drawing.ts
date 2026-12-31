import type { ChartView } from "../motion/chart-view";
import { barShape, barWidthIn } from "./bar-shape";

/** A month of the bars. Its place counts months along the whole history, so it is the same in every period. */
export interface BarMonth {
  readonly key: string;
  readonly place: number;
  /** Null is a month with no figure, which has no bar. */
  readonly value: number | null;
  /** The classes of the bar's group and of the bar, for one drawn after its month has left the period. */
  readonly state: string;
  readonly tone: string;
}

/** The bars of one period. From the place `pending` on they stand `gap` farther right. */
export interface BarScene {
  readonly months: readonly BarMonth[];
  readonly pending: number | null;
  readonly gap: number;
  /** Another number when the bars share no month with those before, so their places cannot be compared. */
  readonly history: number;
}

const bandIn = (view: ChartView): number => view.plot.width / (view.time[1] - view.time[0]);

/** The left edge of a month's band in a view. */
export function bandLeft(view: ChartView, { pending, gap }: BarScene, place: number): number {
  return view.plot.left + (place - view.time[0]) * bandIn(view) + (pending !== null && place >= pending ? gap : 0);
}

/** Where the dashed line before the month in progress stands. */
export function dividerAt(view: ChartView, scene: BarScene): number {
  return bandLeft(view, scene, scene.pending ?? 0) - scene.gap / 2;
}

/** A month's bar as a view shows it, drawn afresh, so its corners and its gap to the zero line keep their size. */
export function barPath(view: ChartView, scene: BarScene, { place, value }: Pick<BarMonth, "place" | "value">): string {
  const band = bandIn(view);
  const width = barWidthIn(band);
  const unit = view.plot.height / (view.value[1] - view.value[0]);
  return barShape({
    x: bandLeft(view, scene, place) + (band - width) / 2,
    width,
    zero: view.plot.top + view.value[1] * unit,
    size: Math.abs(value ?? 0) * unit,
    up: (value ?? 0) >= 0,
  });
}

/** The place of the first of `keys`, given the places of the months before; null when they share no month. */
export function firstPlace(before: ReadonlyMap<string, number>, keys: readonly string[]): number | null {
  for (let index = keys.length - 1; index >= 0; index -= 1) {
    const place = before.get(keys[index] ?? "");
    if (place !== undefined) return place - index;
  }
  return null;
}

/** The months of `before` that `to` no longer has. */
export function leavingMonths(before: BarScene, to: BarScene): readonly BarMonth[] {
  const stays = new Set(to.months.map(({ key }) => key));
  return before.months.filter(({ key }) => !stays.has(key));
}
