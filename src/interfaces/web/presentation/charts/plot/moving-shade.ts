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
export function drawShade(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  picture: ShadePicture,
  width: number,
  height: number,
) {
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

/** Half of a picture at 60 a second. With a graphics chip a trial takes 2 to 6 ms, without one 16 to 32 (2026-12-31). */
export const QUICK_MS = 8;
/** The page has opened and its first drawing rests by then. */
const TRIAL_AFTER_MS = 2000;
/** As large as a chart, with edges as long as a line of many points. */
const TRIAL = { width: 700, height: 300, places: 120 };

function trialPicture(): ShadePicture {
  const { width, height, places } = TRIAL;
  const edge = (depth: number): string =>
    Array.from({ length: places + 1 }, (_, index) => {
      const x = (index * width) / places;
      return `${x.toFixed(1)},${(height * depth + 20 * Math.sin(index / 5)).toFixed(1)}`;
    }).join("L");
  const layers = LAYER_LIGHT.map((light) => `M0,0L${edge(1 - light * 0.7)}L${String(width)},0Z`);
  const fills = [`M${edge(0.3)}L${String(width)},${String(height)}L0,${String(height)}Z`];
  return {
    shade: { layers, fills, start: 0, end: width, side: 0.2 },
    line: `M${edge(0.3)}`,
    color: "black",
  };
}

/** How long a worker takes for one shading, which chart-worker.ts asks once. */
export function trialMilliseconds(canvas: OffscreenCanvas): number {
  const { width, height } = TRIAL;
  const context = canvas.getContext("2d");
  if (context === null) return Infinity;
  if (canvas.width !== width * 2) [canvas.width, canvas.height] = [width * 2, height * 2];
  context.setTransform(2, 0, 0, 2, 0, 0);
  const start = performance.now();
  drawShade(context, trialPicture(), width, height);
  context.getImageData(0, 0, 1, 1);
  return performance.now() - start;
}

/** Whether the canvas is quick on this device; null until it has been tried. */
let quick: boolean | null = null;
let planned = false;

/**
 * Draws the shading twice where nobody sees it and times the second, since the first also starts the canvas up. Without a
 * graphics chip a canvas is slower than the mask it stands in for, so only a quick one is used. Reading a pixel back makes
 * the browser finish the drawing.
 */
export async function tryShade(now: () => number = () => performance.now()): Promise<void> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context === null) {
    quick = false;
    return;
  }
  const { width, height } = TRIAL;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const picture = trialPicture();
  const time = (): number => {
    const start = now();
    drawShade(context, picture, width, height);
    context.getImageData(0, 0, 1, 1);
    return now() - start;
  };
  time();
  // A pause between the two, so a slow device is never held up for both at once.
  await new Promise((resolve) => setTimeout(resolve));
  quick = time() < QUICK_MS;
  canvas.width = 0;
  canvas.height = 0;
}

/** Tries the canvas once in a visit, when the page is quiet. Until then a change of period keeps the mask. */
export function planTrial(): void {
  if (planned || quick !== null) return;
  planned = true;
  setTimeout(() => {
    planned = false;
    // A page out of sight is slowed down by the browser. The next chart drawn plans the trial again.
    if (quick === null && document.visibilityState === "visible") void tryShade();
  }, TRIAL_AFTER_MS);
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

/** Puts the canvas in place of the shading of `root`; null where there is no quick one, and the shading stays. */
export function raiseShade(root: Element): ShadeStand | null {
  if (quick !== true) return null;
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
