import type { ChartView } from "../motion/chart-view";
import { barPath, dividerAt } from "../plot/bar-drawing";
import type { BarsPicture } from "./messages";
import { glideAt, paint, stroke } from "./pen";

/** Draws moving bars from the same shapes the page draws them with (plot/bar-drawing.ts). */
export function paintBars(
  context: OffscreenCanvasRenderingContext2D,
  { bars, to }: BarsPicture,
  view: ChartView,
  now: number,
): void {
  for (const bar of bars) {
    context.globalAlpha = glideAt(bar.opacity, now);
    context.fillStyle = paint(bar.fill);
    context.fill(new Path2D(barPath(view, to, bar)));
  }
}

/** The dashed line before the month in progress, which is not cut at the plot. */
export function paintDivider(
  context: OffscreenCanvasRenderingContext2D,
  { divider, to }: BarsPicture,
  view: ChartView,
): void {
  if (divider === null || to.pending === null) return;
  const x = dividerAt(view, to);
  const path = new Path2D();
  path.moveTo(x, divider.top);
  path.lineTo(x, divider.bottom);
  context.globalAlpha = 1;
  context.setLineDash([...divider.dash]);
  stroke(context, path, paint(divider.color), divider.width);
  context.setLineDash([]);
}
