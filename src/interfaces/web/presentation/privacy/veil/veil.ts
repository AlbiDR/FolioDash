import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { prefersReducedMotion } from "../../../shared/motion/reduced-motion";
import { MASK } from "../privacy-choice";
import {
  type AmountParts,
  amountParts,
  blanked,
  digitFrames,
  FLAT,
  type InkStyle,
  isLarge,
  lineInk,
  MIDDLE,
  pressFrames,
} from "./veil-ink";
import { passing, pastFrom, type VeilPath, type VeilState, veilEasing, veilPath } from "./veil-path";
import { forgetBlocks, type Place, placeOf, textSpan } from "./veil-place";

/**
 * Hiding starts here, not at the figure: by then the digits are pressed to a third of their height, and they are not the
 * amount's digits but zeros in its shape. So nothing of the amount is drawn in any frame after the press (UXC-5).
 */
const HIDE_FROM = 0.5;
/** The speed a rested amount starts with, in parts of the way per millisecond, so it answers in the first frame. */
const PUSH = 0.002;
/** An amount this many pixels down the screen answers last, --time-veil-wave after the first. */
const REACH = 640;

export interface Veil {
  /** The amount was hidden or shown. `figure` is what it says while it is shown; its own text is already the new one. */
  change(figure: string, hidden: boolean): void;
  /** Ends what is drawn over the amount at once, and leaves its own text. */
  stop(): void;
}

export interface VeilOptions {
  /** How the figure's text is split; an amount's own way when not given. */
  readonly parts?: (figure: string) => AmountParts | null;
  /** Nothing is drawn over the amount any more, or nothing ever was because it simply changed. */
  readonly ended?: () => void;
}

/** The edge of an amount that never moves: what is drawn over it is set from there. */
type Edge = "left" | "right";

/** What is drawn over one amount, and the parts of it that move. */
interface Picture {
  readonly over: HTMLElement;
  /** The figure, and each of its digits. */
  readonly run: HTMLElement;
  readonly digits: readonly HTMLElement[];
  readonly path: SVGPathElement;
  readonly end: HTMLElement;
  readonly from: Edge;
  readonly ink: string;
  readonly mask: string;
}

/** One amount's turn in a press. Each step is taken for all of them before the next, so reading never waits for writing. */
interface Turn {
  read(): void;
  /** Puts the other text in its place for one reading, never the hidden digits: which edge stands still between the two? */
  swap(): void;
  compare(): void;
  draw(): void;
  measure(): void;
  play(): void;
}

const motion = createMotion(() => prefersReducedMotion() || window.matchMedia("(forced-colors: active)").matches);
const turns = new Map<Veil, Turn>();

/** Runs after every amount of the press has its new text, in the task of the press and so before the page is painted. */
function flush(): void {
  const all = [...turns.values()];
  turns.clear();
  for (const phase of ["read", "swap", "compare", "draw", "measure", "play"] as const)
    for (const turn of all) turn[phase]();
  forgetBlocks();
}

const inkPart = (name: string, says?: string): HTMLElement => {
  const element = document.createElement("veil-ink");
  element.className = name;
  if (says !== undefined) element.dataset["c"] = says;
  return element;
};

/** The line lies in a drawing of its own, one text size wide and high, which stands on the line of the text. */
function inkLine(from: Edge, { pitch, spacing }: InkStyle): [SVGSVGElement, SVGPathElement] {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 100 100");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-linecap", "round");
  const start = (from === "right" ? MASK.length * pitch : 0) - spacing / 2;
  path.setAttribute("d", `M${String(start)} ${String(100 - MIDDLE)}H${from === "right" ? "-1200" : "1200"}`);
  svg.append(path);
  return [svg, path];
}

/** Draws the figure and its mask over the amount, from the edge that never moves. Every word in it is an attribute. */
function drawOver(element: HTMLElement, parts: AmountParts, { style, ink }: Place, from: Edge): Picture {
  const over = inkPart("veil masked");
  over.ariaHidden = "true";
  over.dataset["from"] = from;
  const [svg, path] = inkLine(from, style);
  const sign = inkPart("veil-sign", parts.sign);
  const unit = inkPart("veil-unit", parts.unit);
  const run = inkPart("veil-run");
  const digits = Array.from(parts.digits, () => inkPart("veil-digit"));
  const still = inkPart("veil-room", from === "right" ? parts.unit : parts.sign);
  run.append(...(from === "right" ? [...digits, still] : [still, ...digits]));
  over.append(sign, svg, inkPart("veil-room", MASK), unit, run);
  element.dataset["veiled"] = "";
  element.append(over);
  return { over, run, digits, path, end: from === "right" ? sign : unit, from, ink, mask: "" };
}
const say = (picture: Picture, digits: string): void => {
  picture.digits.forEach((digit, index) => (digit.dataset["c"] = digits[index] ?? ""));
};

/**
 * Hiding and showing one amount. Its text is the new one in the frame of the press, for assistive technology too; what is
 * drawn over it shows the way there. Shown, the dots run out into a line and the exact digits stand up out of it.
 * Hidden, the figure is already pressed and unreadable in the first frame, becomes one line, and parts into the dots.
 * Pressed again midway it turns round from where it is drawn, at the speed it has. Without movement it simply changes.
 */
export function createVeil(element: HTMLElement, options: VeilOptions = {}): Veil {
  const { parts: partsOf = amountParts, ended } = options;
  let picture: Picture | null = null;
  let place: Place | null = null;
  let parts: AmountParts | null = null;
  let way: { readonly path: VeilPath; readonly clock: Animation } | null = null;

  const stop = (): void => {
    turns.delete(veil);
    way = null;
    if (picture === null) {
      ended?.();
      return;
    }
    for (const moving of [picture.over, picture.path, picture.end, picture.run, ...picture.digits]) motion.stop(moving);
    picture.over.remove();
    delete element.dataset["veiled"];
    picture = null;
    ended?.();
  };
  /** Where the way goes on from: where it is drawn, or its rest. Hiding never goes on from where a figure can be read. */
  const state = (hidden: boolean, time: number, earliest: number): VeilState => {
    const [part, speed] = way === null ? [hidden ? 0 : 1, 0] : way.path.at(Number(way.clock.currentTime ?? 0));
    if (!hidden) return way === null ? [part, -PUSH] : [part, speed];
    return part < earliest ? passing(veilPath([0, PUSH], 1, time), earliest) : [part, speed];
  };
  const play = (hidden: boolean, time: number, wave: number): void => {
    if (picture === null || place === null || parts === null) {
      stop();
      return;
    }
    // Showing, an amount farther down starts later. Hiding, all start at once and one farther down takes longer.
    // What follows it on its line has moved up already, so there it starts as a line no longer than its mask.
    const short = hidden && place.followed && picture.from === "left";
    const from = state(hidden, time + wave, short ? FLAT : HIDE_FROM);
    const path = veilPath(from, hidden ? 1 : 0, hidden ? time + wave : time, hidden || way !== null ? 0 : wave);
    const timing = { duration: path.time, easing: veilEasing(path, hidden ? 1 : 0), fill: "both" as const };
    const said = hidden ? blanked(parts.digits) : parts.digits;
    const ink = lineInk(place.style, said, short ? 0 : Infinity);
    const clock = motion.play(picture.path, ink.line, timing);
    if (clock === null) {
      stop();
      return;
    }
    motion.play(picture.end, ink.end(picture.from), timing);
    if (picture.mask !== picture.ink) {
      const colors = [{ color: picture.ink }, { color: picture.ink, offset: FLAT }, { color: picture.mask }];
      motion.play(picture.over, colors, timing);
    }
    const { style } = place;
    const { from: edge, run, digits } = picture;
    // Once they are flat the digits are gone, so hiding moves them no longer than that.
    const flat = hidden ? pastFrom(path, FLAT) : path.time;
    const press = { ...timing, duration: flat, easing: veilEasing(path, hidden ? 1 : 0, flat) };
    if (!isLarge(style)) motion.play(run, pressFrames(ink.bar), press);
    else {
      const last = Math.max(1, said.length - 1);
      digits.forEach((digit, index) => {
        const along = (edge === "right" ? last - index : index) / last;
        motion.play(digit, digitFrames(style, said[index] ?? "0", ink.bar, along), press);
      });
    }
    const mine = { path, clock };
    way = mine;
    clock.finished.then(
      () => {
        if (way === mine) stop();
      },
      () => undefined,
    );
  };

  const veil: Veil = {
    change(figure, hidden) {
      const known = partsOf(figure);
      const text = element.firstChild;
      if (
        known === null ||
        !(text instanceof Text) ||
        (picture !== null && known.digits.length !== parts?.digits.length)
      ) {
        stop();
        return;
      }
      parts = known;
      // What still stands of a figure goes in the task of the press.
      if (picture !== null) say(picture, hidden ? blanked(known.digits) : known.digits);
      if (turns.size === 0) queueMicrotask(flush);
      const fresh = picture === null;
      let now: readonly [number, number] | null = null;
      let said = "";
      let edge: Edge = "left";
      let left: number[] = [];
      let time = 0;
      let wave = 0;
      turns.set(veil, {
        read() {
          if (fresh) place = placeOf(element, hidden);
          if (fresh && place !== null) now = textSpan(text);
        },
        swap() {
          if (now === null) return;
          said = text.data;
          text.data = hidden ? known.sign + blanked(known.digits) + known.unit : known.sign + MASK + known.unit;
        },
        compare() {
          if (now === null) return;
          const other = textSpan(text);
          edge = Math.abs(other[0] - now[0]) <= Math.abs(other[1] - now[1]) ? "left" : "right";
        },
        draw() {
          if (now === null || place === null || parts === null) return;
          text.data = said;
          picture = drawOver(element, parts, place, edge);
          say(picture, hidden ? blanked(parts.digits) : parts.digits);
        },
        measure() {
          if (picture === null || place === null) return;
          const style = getComputedStyle(element);
          time = timingFrom(style, hidden ? "--time-veil-hide" : "--time-veil-show").duration;
          wave = timingFrom(style, "--time-veil-wave").duration * Math.min(1, Math.max(0, place.top / REACH));
          if (!fresh) return;
          picture = { ...picture, mask: getComputedStyle(picture.over).color };
          left = picture.digits.map((digit) => digit.getBoundingClientRect().left * devicePixelRatio);
        },
        play() {
          // Safari sets the letters of plain text on whole pixels of the screen. The digits stand on the same ones, so
          // nothing shifts when the text takes over.
          left.forEach((at, index) => {
            const digit = picture?.digits[index];
            if (digit !== undefined) digit.style.left = `${((Math.floor(at) - at) / devicePixelRatio).toFixed(4)}px`;
          });
          play(hidden, time, wave);
        },
      });
    },
    stop,
  };
  return veil;
}
