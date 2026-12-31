import type { Glide, Pace, Rgb } from "./messages";

const known = new Map<string, Rgb>();
let sample: CanvasRenderingContext2D | null = null;
/** A color as the screen shows it, whatever way the stylesheet mixes it. */
export function rgb(color: string): Rgb {
  const before = known.get(color);
  if (before !== undefined) return before;
  sample ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (sample === null) return [0, 0, 0];
  sample.clearRect(0, 0, 1, 1);
  sample.fillStyle = color;
  sample.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = sample.getImageData(0, 0, 1, 1).data;
  known.set(color, [red, green, blue]);
  return [red, green, blue];
}

/** The dashes of a stroke, as a canvas takes them. */
export const dashOf = (style: CSSStyleDeclaration): readonly number[] =>
  style.strokeDasharray === "none" ? [] : style.strokeDasharray.split(",").map(parseFloat);

/** In how many steps the easing is written down: finer than any picture of the longest change. */
const STEPS = 240;
const easings = new Map<string, readonly number[]>();
/** An easing as numbers, read from the browser's own clock, so the worker keeps the page's pace exactly. */
function easedBy(easing: string): readonly number[] {
  const before = easings.get(easing);
  if (before !== undefined) return before;
  const clock = new Animation(new KeyframeEffect(null, [], { duration: STEPS, easing, fill: "both" }));
  const eased = Array.from({ length: STEPS + 1 }, (_, step) => {
    clock.currentTime = step;
    return clock.effect?.getComputedTiming().progress ?? 1;
  });
  clock.cancel();
  easings.set(easing, eased);
  return eased;
}

/** When an animation of the page began and how it runs, for a worker, whose clock starts at another moment. */
export function paceOf(animation: Animation): Pace {
  const timing = animation.effect?.getTiming();
  const began = animation.startTime ?? document.timeline.currentTime ?? 0;
  return {
    start: performance.timeOrigin + Number(began),
    duration: Number(timing?.duration ?? 0),
    eased: easedBy(timing?.easing ?? "linear"),
  };
}

const STILL: Pace = { start: 0, duration: 0, eased: [1, 1] };
/** A look of an element that is a number, with the way it is on when the stylesheet is moving it. */
export function glideOf(node: Element, name: "opacity" | "strokeWidth"): Glide {
  const now = parseFloat(getComputedStyle(node)[name]);
  const property = name === "opacity" ? "opacity" : "stroke-width";
  const running = node
    .getAnimations()
    .find((animation) => animation instanceof CSSTransition && animation.transitionProperty === property);
  const frames = running?.effect instanceof KeyframeEffect ? running.effect.getKeyframes() : [];
  const [from, to] = [frames[0]?.[name], frames.at(-1)?.[name]].map((value) => parseFloat(String(value)));
  if (running === undefined || from === undefined || to === undefined || Number.isNaN(from + to))
    return { ...STILL, from: now, to: now };
  return { ...paceOf(running), from, to };
}
