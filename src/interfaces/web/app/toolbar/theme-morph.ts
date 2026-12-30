/*
 * Ported from KokonutUI's switch button (https://kokonutui.com), MIT License, Copyright (c) 2025 kokonutUI.
 * Source: the owner's draft of components/kokonutui/switch-button.tsx (React, Tailwind, View Transitions).
 *
 * The motion of the theme control (theme-switch.tsx): the icon parts' morph from their drawn pose and the circle reveal
 * of the new theme. Departures from the draft are listed in theme-switch.tsx and docs/design/ui-history.md.
 */
import { flushSync } from "preact/compat";
import { prefersReducedMotion } from "../../shared/motion/reduced-motion";
import { motionMilliseconds } from "../../shared/ui/motion-timing";
import { hearPresses } from "./theme-presses";

const ANIMATED = ["opacity", "scale", "translate"] as const;
const REVEALING = "data-theme-reveal";
/** Its value from the change of theme on: the page is no longer taken as a picture and answers presses (arrival.css). */
const LIVE = "live";
/** Set with the new theme, in the same style change: no colour transition is started under the reveal. */
const QUIET = "data-theme-quiet";
/**
 * Set for the reveal in WebKit, which draws no backdrop blur while any view transition runs (WebKit bug 302256), so the
 * toolbar and sidebar glass would lose its blur and read as a glitch. The stylesheet gives the glass a more solid tint
 * for the reveal instead (shared/ui/motion/arrival.css); Chromium and Firefox keep the blur and are left alone.
 */
const BLURLESS = "data-theme-blurless";

/** True in WebKit (Safari, and every browser on iOS), which is the engine without a backdrop blur in view transitions. */
export function dropsBackdropInTransitions(): boolean {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return /AppleWebKit/.test(agent) && !/Chrome\/|Chromium|Edg\//.test(agent);
}

/** Set on a half pressed under a pointer: its icon keeps the pose the pointer gave it (shared/ui/motion/state-navigation.css). */
const HELD = "data-held";

export type Snapshot = Map<Element, Keyframe>;

/** Each part's drawn pose now, including a morph still under way, which then stops so the next one starts from here. */
export function snapshot(parts: readonly Element[]): Snapshot {
  const poses: Snapshot = new Map();
  for (const part of parts) {
    const style = getComputedStyle(part);
    const frame: Keyframe = { offset: 0 };
    for (const property of ANIMATED) frame[property] = style.getPropertyValue(property);
    poses.set(part, frame);
    for (const animation of part.getAnimations()) animation.cancel();
  }
  return poses;
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * The draft's choreography on the motion tokens: rays retract one after another, and wait for the bite on the way back.
 * The bitten disc is the moving picture: the drawn moon takes its place only when both have arrived, and leaves it at once
 * on the way back. A change without a duration holds the old pose through its delay.
 */
export function timing(part: Element, toDark: boolean): KeyframeAnimationOptions {
  const [kind, index = "0"] = ((part as SVGElement).dataset["part"] ?? "").split("-");
  const step = motionMilliseconds(token("--time-stagger"));
  const i = Number(index);
  switch (kind) {
    case "ray":
      return {
        delay: toDark ? (i * step) / 3 : step * 2.5 + i * step * 0.4,
        duration: motionMilliseconds(token("--time-emphasis")),
        easing: token("--ease-settle"),
      };
    case "bite":
      return {
        delay: toDark ? step : 0,
        duration: motionMilliseconds(token("--time-layer")),
        easing: token("--ease-glide"),
      };
    case "disc":
      return {
        delay: toDark ? step * 0.75 : 0,
        duration: motionMilliseconds(token("--time-layer")),
        easing: token("--ease-settle"),
      };
    case "moon":
    case "eclipse":
      return {
        delay: toDark ? step + motionMilliseconds(token("--time-layer")) : 0,
        duration: 0,
      };
    default:
      return {
        duration: motionMilliseconds(token("--time-emphasis")),
        easing: token("--ease-settle"),
      };
  }
}

/**
 * Reads everything the icon's morph needs now, before the theme changes, and returns the way to play it: each part
 * from its snapshot to the pose its stylesheet then gives it. Playing reads nothing, so it costs no style work inside
 * the theme change. Reduced motion keeps the jump.
 */
export function planMorph(from: Snapshot, toDark: boolean): () => void {
  if (prefersReducedMotion()) return () => undefined;
  const plays = [...from].map(([part, frame]) => ({
    part,
    frame,
    options: timing(part, toDark),
  }));
  return () => {
    for (const { part, frame, options } of plays) part.animate([frame, {}], { ...options, fill: "backwards" });
  };
}

/** Plays each part from its snapshot to the pose its stylesheet now gives it; reduced motion keeps the jump. */
export function morph(from: Snapshot, toDark: boolean): void {
  planMorph(from, toDark)();
}

/** True while the document draws a view transition. A browser without the selector has no transition to be inside. */
export function inViewTransition(): boolean {
  try {
    return document.documentElement.matches(":active-view-transition");
  } catch {
    return false;
  }
}

/** What the owner of the theme does when a second press turns the light round on its way (theme-control.tsx). */
export interface ThemeTurn {
  /** The control and what is kept say the theme the light now goes to: back to the one before, or on again. */
  readonly turn: (back: boolean) => void;
  /** Draws the page in the theme the control says. Called when the light has gone back, under the picture. */
  readonly paint: () => void;
}

let revealing = false;
let owner: ThemeTurn | undefined;

/** Called with the change of theme, inside it. Without a reveal there is nothing to turn, and it does nothing. */
export function offerTurn(turn: ThemeTurn): void {
  if (revealing) owner = turn;
}

/** Runs once the page has been drawn with what is set now. */
function afterDrawing(run: () => void): void {
  requestAnimationFrame(() => {
    setTimeout(run, 0);
  });
}

/**
 * While the browser takes its picture of the old theme a pointer rests on the root and on no control, so the icon under it
 * would drop its pose and take it again a frame later. It is held until the pointer moves over the page itself: from then
 * on the browser knows again what is under it.
 */
function holdPose(button: HTMLElement): void {
  if (!button.matches(":hover")) return;
  button.setAttribute(HELD, "");
  const release = (event: Event): void => {
    if (event.target === document.documentElement) return;
    button.removeAttribute(HELD);
    window.removeEventListener("pointermove", release);
  };
  window.addEventListener("pointermove", release);
}

/** The icon follows the light: each part goes from its drawn pose to the one of the theme the control then says. */
function turnIcon(button: HTMLElement, change: () => void): void {
  const control = button.closest<HTMLElement>("[data-shows]");
  const poses = snapshot([...(control?.querySelectorAll("[data-part]") ?? [])]);
  flushSync(change);
  morph(poses, control?.dataset["shows"] === "dark");
}

/**
 * The hole in the old picture, from the button to the farthest corner. Its first frame is the button itself, so it shows
 * where it comes from. Two arcs make the circle; the outer edge lies well outside the screen.
 */
function holeFrom(button: HTMLElement): [string, string] {
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const near = Math.min(box.width, box.height) / 2;
  const arc = (radius: number, across: number): string =>
    `a${String(radius)} ${String(radius)} 0 1 0 ${String(across)} 0`;
  return [near, far].map(
    (radius) =>
      `path(evenodd, "M-9999 -9999H19999V19999H-9999ZM${String(x - radius)} ${String(y)}${arc(radius, 2 * radius)}${arc(radius, -2 * radius)}Z")`,
  ) as [string, string];
}

/**
 * Spreads the new theme from the button as a circle; without view transitions, or with reduced motion, it switches at
 * once. Everything is read before the change: inside it only `apply` runs, with the page's colour transitions held off.
 *
 * Only the old theme is a picture. The new one is the page itself, seen through a growing hole in that picture, and the
 * picture takes no pointer, so every press is the browser's own press on the control under it. A press on the button
 * sends the circle back from where it is, and once more sends it on; a press anywhere else ends it at once
 * (theme-presses.ts). The page keeps the new theme under the picture until the circle has gone all the way back; only then
 * does it take the old one again.
 *
 * With `turns` false the button has more to offer than the way back, so a second press on it is like one anywhere else: it
 * ends the circle and the button does what it says next.
 */
export function revealFrom(button: HTMLElement, apply: () => void, turns = true): void {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion() || revealing || inViewTransition()) {
    apply();
    return;
  }
  const hole = holeFrom(button);
  const timing = { duration: motionMilliseconds(token("--time-reveal")), easing: token("--ease-morph") };
  const root = document.documentElement;
  root.setAttribute(REVEALING, "");
  if (dropsBackdropInTransitions()) root.setAttribute(BLURLESS, "");
  revealing = true;
  owner = undefined;
  holdPose(button);
  let running = true;
  let back = false;
  let spread: Animation | undefined;
  let hold: Animation | undefined;
  /** Pressed again before the browser had even made the change: it is turned round as soon as there is something to turn. */
  let early = false;
  const turn = (): void => {
    if (owner === undefined) {
      early = !early;
      return;
    }
    back = !back;
    turnIcon(button, () => owner?.turn(back));
    clearTimeout(deadline);
    deadline = setTimeout(end, 2 * timing.duration);
    if (spread === undefined) return;
    // A circle that has not moved yet has no way back, and turned round it would start from its far end.
    if (Number(spread.currentTime ?? 0) > 0) spread.reverse();
    else end();
  };
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(() => {
      root.setAttribute(QUIET, "");
      root.setAttribute(REVEALING, LIVE);
      flushSync(apply);
      if (early) turn();
    });
  } catch {
    root.removeAttribute(REVEALING);
    root.removeAttribute(QUIET);
    root.removeAttribute(BLURLESS);
    revealing = false;
    apply();
    return;
  }
  const stop = (): void => {
    if (!running) return;
    running = false;
    if (back) owner?.paint();
  };
  const end = (): void => {
    if (!running) return;
    stop();
    transition.skipTransition();
  };
  // By the wall clock, because a page that draws no frame never finishes an animation and would keep its old picture.
  let deadline = setTimeout(end, 2 * timing.duration);
  transition.ready
    .then(() => {
      if (!running) return;
      if (back) {
        // Turned round before the first frame: there is no circle yet to send back.
        end();
        return;
      }
      // The stacking order says nothing here: it keeps the circle off Chromium's compositor, which for some places of
      // the button draws only the first frame of a growing path and then the whole new theme at once.
      spread = root.animate(
        { clipPath: hole, zIndex: [0, 1] },
        { ...timing, fill: "both", pseudoElement: "::view-transition-old(root)" },
      );
      // The picture stays until it is known which theme does, so the page is never drawn in the one it is leaving.
      hold = root.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: 1e7,
        pseudoElement: "::view-transition-old(root)",
      });
      spread.onfinish = end;
    })
    .catch(() => {
      // Skipped, for example by a page change starting its own transition; the theme is already applied.
    });
  const over = transition.finished
    .catch(() => undefined)
    .then(() => {
      clearTimeout(deadline);
      stop();
      spread?.cancel();
      hold?.cancel();
      root.removeAttribute(REVEALING);
      root.removeAttribute(BLURLESS);
      revealing = false;
      const loud = (): void => {
        if (!revealing) root.removeAttribute(QUIET);
      };
      // The old theme has only just come back: its colours are drawn once before any transition may run on them.
      if (back) afterDrawing(loud);
      else loud();
    });
  hearPresses({ button: turns ? button : undefined, running: () => running, turn, end, over });
}
