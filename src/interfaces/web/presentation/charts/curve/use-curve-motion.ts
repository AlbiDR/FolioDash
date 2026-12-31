import { useState } from "preact/hooks";
import type { ChartGeometry } from "../line-chart-geometry";
import { viewOf } from "../motion/chart-view";
import { type SceneDrawing, useViewMotion } from "../motion/use-view-motion";
import { linesPicture } from "../worker/lines-look";
import { type CurveParts, type CurveScene, curveParts, mixedScene, paintCurve, placeMarks } from "./curve-paint";

/** Draws curves in one chart, and remembers the parts of the page it draws them with. */
function createCurveDrawing(): SceneDrawing<CurveScene> {
  let parts: { readonly root: Element; readonly scene: CurveScene; readonly found: CurveParts } | null = null;
  return {
    compare: (before, to) => (before === to ? "same" : "moves"),
    mix: mixedScene,
    picture: linesPicture,
    paint(root, to, view, change) {
      if (parts?.root !== root || parts.scene !== to) parts = { root, scene: to, found: curveParts(root) };
      paintCurve(parts.found, change === null ? to : mixedScene(change.before, to, change.share), view, change);
      placeMarks(root, view, change !== null);
    },
  };
}

/**
 * Draws a chart's curve and moves it from one period to the next (motion/use-view-motion.ts). Another step has a curve of
 * its own, and the line goes from one to the other day by day. The drawing is the one of curve-paint.ts on every frame.
 */
export function useCurveMotion(
  options: Omit<Parameters<typeof useViewMotion<CurveScene>>[0], "drawing" | "view"> & {
    readonly geometry: ChartGeometry;
  },
): void {
  const { geometry, ...rest } = options;
  const [drawing] = useState(createCurveDrawing);
  useViewMotion({ ...rest, view: viewOf(geometry), drawing });
}
