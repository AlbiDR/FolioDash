import { type AreaShade, LAYER_LIGHT, sideStops, STRONGEST } from "./area-shade";

/** What the shading of one frame is drawn from. */
export interface ShadePicture {
  readonly shade: AreaShade;
  /** The line over the fill, which the color leaves out. */
  readonly line: string;
  readonly color: string;
}

/** As wide as the line is drawn (charts.css, path.area-cut). */
const LINE_WIDTH = 2;

/**
 * Draws the shading under a line without its mask, from the same shapes. WebKit makes a mask on the processor, anew for
 * every picture, which cost a chart on its way to another period some of its frames. Each layer adds the same share of
 * strength, so where all of them lie the picture is whole, and only then is it cut to the fill, faded and colored.
 */
export function drawShade(context: CanvasRenderingContext2D, picture: ShadePicture, width: number, height: number) {
  const { shade, line, color } = picture;
  const all = (paint: string | CanvasGradient, how: GlobalCompositeOperation): void => {
    context.globalCompositeOperation = how;
    context.fillStyle = paint;
    context.fillRect(0, 0, width, height);
  };
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.fillStyle = `rgb(0 0 0 / ${String(1 / LAYER_LIGHT.length)})`;
  for (const layer of shade.layers) context.fill(new Path2D(layer));
  context.globalCompositeOperation = "destination-in";
  context.fillStyle = "black";
  context.fill(new Path2D(shade.fills.join("")));
  context.globalCompositeOperation = "destination-out";
  context.lineWidth = LINE_WIDTH;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.stroke(new Path2D(line));
  const fade = context.createLinearGradient(shade.start, 0, shade.end, 0);
  for (const [offset, opacity] of sideStops(shade.side))
    fade.addColorStop(offset, `rgb(0 0 0 / ${(opacity * STRONGEST).toFixed(4)})`);
  all(fade, "destination-in");
  all(color, "source-in");
}

/** The elements that stand in for each other: the shading at rest, and the canvas it is drawn on while the view moves. */
export interface ShadeStand {
  readonly still: Element;
  readonly frame: Element;
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly color: string;
  readonly size: { readonly width: number; readonly height: number };
}

/** Puts the canvas in place of the shading of `root`; null where there is none to draw on, and the shading stays. */
export function raiseShade(root: Element): ShadeStand | null {
  const [still, frame] = [root.querySelector(".area-shade"), root.querySelector(".area-moving")];
  const canvas = frame?.querySelector("canvas") ?? null;
  const stop = root.querySelector(".chart-area-fade > stop");
  const box = still?.closest("svg")?.viewBox.baseVal;
  const context = canvas?.getContext("2d") ?? null;
  if (still === null || frame === null || canvas === null || stop === null || box == null || context === null)
    return null;
  const { width, height } = box;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  canvas.style.width = `${String(width)}px`;
  canvas.style.height = `${String(height)}px`;
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  frame.setAttribute("width", String(width));
  frame.setAttribute("height", String(height));
  frame.removeAttribute("display");
  still.setAttribute("display", "none");
  return {
    still,
    frame,
    canvas,
    context,
    color: getComputedStyle(stop).stopColor,
    size: { width, height },
  };
}

/** Gives the place back to the shading at rest, and the memory of the canvas with it. */
export function lowerShade({ still, frame, canvas }: ShadeStand): void {
  still.removeAttribute("display");
  frame.setAttribute("display", "none");
  canvas.width = 0;
  canvas.height = 0;
}
