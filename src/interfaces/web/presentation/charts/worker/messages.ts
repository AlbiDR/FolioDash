import type { CurveScene } from "../curve/curve-paint";
import type { ChartView } from "../motion/chart-view";
import type { BarScene } from "../plot/bar-drawing";
import type { DotKind } from "../plot/chart-marks";

/** A color a canvas can make see-through: red, green and blue, from 0 to 255. */
export type Rgb = readonly [number, number, number];

/** A look that may be on its way to another one, such as a line that steps back while others are picked. */
export interface Glide extends Pace {
  readonly from: number;
  readonly to: number;
}

/** When something began, in milliseconds since 1970, how long it takes and how far it is at equal steps of that time. */
export interface Pace {
  readonly start: number;
  readonly duration: number;
  readonly eased: readonly number[];
}

/** A mark that is an element of its own: a line's first or last dot, or a checkpoint. */
export interface PicturedMark {
  readonly time: number;
  readonly value: number;
  /** The line it begins, which it stays on. */
  readonly first: string | null;
  /** The radius of a dot; null for a checkpoint. */
  readonly radius: number | null;
  readonly fill: Rgb;
  readonly edge: Rgb;
  readonly width: number;
}

/** One group of the chart's drawing, in the order they lie over each other, with the look its styles give it. */
export interface PicturedGroup {
  /** The line of the scene it draws; null for one with marks alone. */
  readonly line: string | null;
  readonly opacity: Glide;
  readonly color: Rgb;
  readonly width: Glide;
  readonly dash: readonly number[];
  readonly round: boolean;
  readonly graded: boolean;
  readonly shaded: boolean;
  /** Null where the line has no dots. */
  readonly dots: Readonly<Record<DotKind, { readonly edge: Rgb; readonly fill: Rgb | null }>> | null;
  readonly marks: readonly PicturedMark[];
}

/** A line chart on its way: what it was, what it becomes and how its lines look. */
export interface LinesPicture {
  readonly kind: "lines";
  readonly before: CurveScene;
  readonly to: CurveScene;
  readonly groups: readonly PicturedGroup[];
}

/** The monthly bars on their way: each bar, those that leave first, and the dashed line before the month in progress. */
export interface BarsPicture {
  readonly kind: "bars";
  readonly to: BarScene;
  readonly bars: readonly {
    readonly place: number;
    readonly value: number;
    readonly fill: Rgb;
    readonly opacity: Glide;
  }[];
  readonly divider: {
    readonly top: number;
    readonly bottom: number;
    readonly color: Rgb;
    readonly width: number;
    readonly dash: readonly number[];
  } | null;
}

export type Picture = LinesPicture | BarsPicture;

/** A change of a chart, whole: with it the worker draws every picture of the way by itself. */
export interface Handed extends Pace {
  readonly picture: Picture;
  readonly from: ChartView;
  readonly view: ChartView;
  /** Where the lines or bars are cut while they move, in chart units. */
  readonly clip: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** The size of the chart in chart units, and how many pixels of the screen one unit is: a chart is seldom a whole number wide. */
  readonly size: { readonly width: number; readonly height: number };
  readonly scale: number;
  /** The canvas in pixels of the screen, and how many of them lie around the chart. */
  readonly sheet: { readonly width: number; readonly height: number; readonly margin: number };
}

export type ToWorker =
  | { readonly say: "canvas"; readonly canvas: OffscreenCanvas }
  | { readonly say: "draw"; readonly turn: number; readonly change: Handed }
  | { readonly say: "stop" };

export type FromWorker =
  /** This device draws a picture quickly enough for it. */
  | { readonly say: "quick" }
  /** The first picture of a change is on the canvas. */
  | { readonly say: "drawn"; readonly turn: number };

/** Room around the chart for the marks on its edge, in chart units. */
export const AROUND = 12;
