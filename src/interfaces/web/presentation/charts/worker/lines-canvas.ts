import {
  circle,
  type CurveLine,
  DOT_GROUPS,
  dotGroups,
  mixedScene,
  placedDots,
  sizeAt,
  touch,
} from "../curve/curve-paint";
import { type CurveDrawing, curveStrength, drawCurve, drawInvested } from "../curve/curve-drawing";
import { type ChartView, placedIn } from "../motion/chart-view";
import { areaShade } from "../plot/area-shade";
import { CHECKPOINT_REACH, diamond, DOT_KINDS } from "../plot/chart-marks";
import { drawShade } from "../plot/moving-shade";
import type { Handed, LinesPicture, PicturedGroup, PicturedMark } from "./messages";
import { glideAt, paint, stroke } from "./pen";

/** Draws moving lines from the same shapes the page draws them with (curve/curve-paint.ts). */
export function linesPainter(context: OffscreenCanvasRenderingContext2D) {
  const shadeCanvas = new OffscreenCanvas(1, 1);
  const shadeContext = shadeCanvas.getContext("2d");

  const shading = (drawing: CurveDrawing, group: PicturedGroup, view: ChartView, change: Handed): void => {
    const shade = areaShade(drawing.areas, drawing.shape, view.plot.top + view.plot.height);
    if (shade === null || shadeContext === null) return;
    const { sheet, scale } = change;
    if (shadeCanvas.width !== sheet.width || shadeCanvas.height !== sheet.height)
      [shadeCanvas.width, shadeCanvas.height] = [sheet.width, sheet.height];
    shadeContext.setTransform(scale, 0, 0, scale, sheet.margin, sheet.margin);
    const { width, height } = change.size;
    drawShade(shadeContext, { shade, line: drawing.line, color: paint(group.color) }, width, height);
    // Pixel on pixel, so nothing is drawn a second time at another size.
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(shadeCanvas, 0, 0);
    context.restore();
  };

  /** The line's color across the plot, quieter where less is known. */
  const strength = (line: CurveLine, group: PicturedGroup, view: ChartView): string | CanvasGradient => {
    const stops = group.graded ? curveStrength(line.curve, view) : null;
    if (stops === null) return paint(group.color);
    const { left, width } = view.plot;
    const gradient = context.createLinearGradient(left, 0, left + width, 0);
    stops.forEach((stop, index) => {
      gradient.addColorStop(index / (stops.length - 1), paint(group.color, stop));
    });
    return gradient;
  };

  const dots = (
    line: CurveLine,
    group: PicturedGroup,
    view: ChartView,
    picture: LinesPicture,
    share: number,
    opacity: number,
  ): void => {
    if (group.dots === null) return;
    const old = picture.before.lines.find(({ id }) => id === line.id)?.dots ?? [];
    const groups = dotGroups(line.dots, old);
    const shown = { stay: 1, come: share, leave: 1 - share };
    const { sizes } = picture.to;
    context.setLineDash([]);
    context.lineCap = "round";
    for (const name of DOT_GROUPS) {
      const placed = placedDots(groups[name], line.curve, view, true);
      context.globalAlpha = opacity * shown[name];
      for (const kind of DOT_KINDS) {
        const { radius, edge } = sizes[kind];
        const look = group.dots[kind];
        const whole = placed[kind].filter(({ size }) => size === 1);
        const path = new Path2D(whole.map(({ x, y }) => touch(x, y)).join(""));
        stroke(context, path, paint(look.edge), radius * 2 + edge);
        if (look.fill !== null) stroke(context, path, paint(look.fill), radius * 2 - edge);
        const passing = placed[kind].filter(({ size }) => size !== 1);
        if (passing.length === 0) continue;
        const rings = new Path2D(passing.map(({ x, y, size }) => circle(x, y, radius * size)).join(""));
        context.fillStyle = paint(look.fill ?? look.edge);
        context.fill(rings);
        stroke(context, rings, paint(look.edge), edge);
      }
    }
    context.globalAlpha = opacity;
  };

  const mark = (own: PicturedMark, view: ChartView, begins: ReadonlyMap<string, readonly [number, number]>): void => {
    const { x, y } = placedIn(view);
    const start = own.first === null ? undefined : begins.get(own.first);
    if (own.first !== null && start === undefined) return;
    const [across, down] = start ?? [x(own.time), y(own.value)];
    const size = own.first === null ? sizeAt(across, view) : 1;
    if (size === 0) return;
    const shape =
      own.radius === null ? diamond({ x: across, y: down }, CHECKPOINT_REACH * size) : circle(across, down, own.radius);
    const path = new Path2D(shape);
    context.setLineDash([]);
    context.lineJoin = "round";
    context.fillStyle = paint(own.fill);
    context.fill(path);
    stroke(context, path, paint(own.edge), own.width);
  };

  return (picture: LinesPicture, change: Handed, view: ChartView, share: number, now: number): void => {
    const scene = mixedScene(picture.before, picture.to, share);
    const begins = new Map<string, readonly [number, number]>();
    for (const group of picture.groups) {
      const line = scene.lines.find(({ id }) => id === group.line);
      const opacity = glideAt(group.opacity, now);
      if (opacity === 0) continue;
      context.globalAlpha = opacity;
      if (line !== undefined) {
        const drawing = line.shows === "value" ? drawCurve(line.curve, view, scene.floor, group.shaded) : null;
        const path = drawing?.line ?? drawInvested(line.curve, view, scene.floor);
        const [, x, y] = /^M(-?[\d.]+),(-?[\d.]+)/u.exec(path) ?? [];
        if (x !== undefined && y !== undefined) begins.set(line.id, [Number(x), Number(y)]);
        if (drawing !== null && group.shaded) shading(drawing, group, view, change);
        context.setLineDash([...group.dash]);
        context.lineJoin = "round";
        context.lineCap = group.round ? "round" : "butt";
        stroke(context, path, strength(line, group, view), glideAt(group.width, now));
        if (line.shows === "value") dots(line, group, view, picture, share, opacity);
      }
      for (const own of group.marks) mark(own, view, begins);
    }
  };
}
