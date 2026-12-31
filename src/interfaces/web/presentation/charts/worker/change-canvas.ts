import { viewAt } from "../motion/chart-view";
import { paintBars, paintDivider } from "./bars-canvas";
import { linesPainter } from "./lines-canvas";
import type { Handed } from "./messages";
import { shareAt } from "./pen";

/**
 * Draws a moving chart on a canvas exactly where the page has it, so the two can take each other's place at any moment.
 */
export function changePainter(canvas: OffscreenCanvas) {
  const context = canvas.getContext("2d");
  if (context === null) return null;
  const paintLines = linesPainter(context);

  return (change: Handed, now: number): void => {
    const { sheet, scale, clip, picture } = change;
    const share = shareAt(change, now);
    const view = viewAt(change.from, change.view, share);
    if (canvas.width !== sheet.width || canvas.height !== sheet.height)
      [canvas.width, canvas.height] = [sheet.width, sheet.height];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, sheet.width, sheet.height);
    context.setTransform(scale, 0, 0, scale, sheet.margin, sheet.margin);
    if (picture.kind === "bars") paintDivider(context, picture, view);
    context.save();
    context.beginPath();
    context.rect(clip.x, clip.y, clip.width, clip.height);
    context.clip();
    if (picture.kind === "bars") paintBars(context, picture, view, now);
    else paintLines(picture, change, view, share, now);
    context.restore();
  };
}
