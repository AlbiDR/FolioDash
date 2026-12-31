import type { ChartView } from "../motion/chart-view";
import { paceOf } from "./look";
import { AROUND, type FromWorker, type Picture, type ToWorker } from "./messages";

/** A change as the page hands it over. */
export interface Change {
  readonly from: ChartView;
  readonly view: ChartView;
  /** What is drawn, asked for once the page has drawn the first frame itself. */
  readonly picture: () => Picture;
}

/** The worker, drawing a change in place of the page. */
export interface StandIn {
  /** Whether it is on the screen by now; until then the page draws. */
  covers(): boolean;
  /** The page has rendered on the way, so where the change goes or how the chart looks may be another. */
  again(change: Change): void;
  /** Gives the place back to the page, which draws what is there in the same moment. */
  end(): void;
}

/** Only Safari's engine holds a page to 60 pictures a second; elsewhere the page draws as often as the screen shows. */
const held = (): boolean =>
  CSS.supports("font", "-apple-system-body") && "transferControlToOffscreen" in HTMLCanvasElement.prototype;

/** A chart's worker. Charts that move together each have one, so none waits for the picture of another. */
interface Helper {
  readonly worker: Worker;
  quick: boolean;
  /** Told when the first picture of a change is on the canvas. */
  drawn: (turn: number) => void;
}
const helpers = new WeakMap<Element, Helper>();
const canvasOf = (root: SVGGElement | null): HTMLCanvasElement | null =>
  root?.ownerSVGElement?.parentElement?.querySelector<HTMLCanvasElement>(":scope > canvas.chart-moving") ?? null;

/**
 * Starts the worker of a chart, which draws its movement once it has answered. A canvas can be handed over once only, so the
 * two stay together until the chart leaves the page, when the function this returns ends the worker.
 */
export function prepareWorker(root: SVGGElement | null): (() => void) | undefined {
  const canvas = canvasOf(root);
  if (canvas === null || helpers.has(canvas) || !held()) return undefined;
  const worker = new Worker(new URL("./chart-worker.ts", import.meta.url), { type: "module" });
  const helper: Helper = { worker, quick: false, drawn: () => undefined };
  helpers.set(canvas, helper);
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.say === "quick") helper.quick = true;
    else helper.drawn(data.turn);
  };
  worker.onerror = () => {
    helper.quick = false;
  };
  const handed = canvas.transferControlToOffscreen();
  worker.postMessage({ say: "canvas", canvas: handed } satisfies ToWorker, [handed]);
  return () => {
    worker.terminate();
  };
}

/**
 * Lets the worker draw a change of a chart on the canvas over it, at 120 pictures a second where Safari holds the page to 60.
 * The page goes on drawing until the first picture is there, and takes its place back at the end; null where the page has to
 * draw all of it.
 */
export function handOver(root: SVGGElement, clock: Animation, clipPath: string, first: Change): StandIn | null {
  const svg = root.ownerSVGElement;
  const canvas = canvasOf(root);
  const helper = canvas === null ? undefined : helpers.get(canvas);
  const clip = svg?.querySelector<SVGRectElement>(`#${CSS.escape(clipPath)} > rect`) ?? null;
  if (helper?.quick !== true || svg === null || canvas === null || clip === null) return null;
  const say = (message: ToWorker): void => {
    helper.worker.postMessage(message);
  };
  const turn = performance.now();
  const size = { width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height };
  // A chart is seldom a whole number of pixels wide, and Safari draws it from the nearest whole pixel of the screen. The
  // canvas does both alike: half a pixel between the two is seen as a twitch when they change places.
  const [box, around, dpr] = [
    svg.getBoundingClientRect(),
    canvas.parentElement?.getBoundingClientRect(),
    devicePixelRatio,
  ];
  if (around === undefined) return null;
  const unit = box.width / size.width;
  const margin = Math.ceil(AROUND * unit * dpr);
  const [left, top] = [Math.round(box.left * dpr) - margin, Math.round(box.top * dpr) - margin];
  const sheet = {
    width: Math.ceil(box.width * dpr) + margin * 2,
    height: Math.ceil(box.height * dpr) + margin * 2,
    margin,
  };
  const cut = {
    x: clip.x.baseVal.value,
    y: clip.y.baseVal.value,
    width: clip.width.baseVal.value,
    height: clip.height.baseVal.value,
  };
  const place = [left / dpr - around.left, top / dpr - around.top, sheet.width / dpr, sheet.height / dpr];
  // Not the frame around the lines: that one fades (state-charts.css), and the chart would come back slowly at the end.
  const show = (byWorker: boolean): void => {
    canvas.style.visibility = byWorker ? "visible" : "hidden";
    for (const part of [root, ...svg.querySelectorAll<SVGElement>("[data-moves]")])
      part.style.opacity = byWorker ? "0" : "";
  };
  let [covers, over, change] = [false, false, first];
  helper.drawn = (told) => {
    if (told !== turn || over || covers) return;
    covers = true;
    show(true);
  };
  const send = (): void => {
    const { from, view, picture } = change;
    const handed = { picture: picture(), from, view, clip: cut, size, scale: unit * dpr, sheet, ...paceOf(clock) };
    say({ say: "draw", turn, change: handed });
  };
  let sent = false;
  clock.ready
    .then(() => {
      if (over) return;
      ["left", "top", "width", "height"].forEach((name, index) => {
        canvas.style.setProperty(name, `${String(place[index])}px`);
      });
      sent = true;
      send();
    })
    .catch(() => undefined);
  return {
    covers: () => covers,
    again(next) {
      change = next;
      if (sent) send();
      if (covers) show(true);
    },
    end() {
      over = true;
      say({ say: "stop" });
      show(false);
    },
  };
}
