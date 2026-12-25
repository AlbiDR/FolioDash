/*
 * Ported from KokonutUI's switch button (https://kokonutui.com), MIT License, Copyright (c) 2025 kokonutUI.
 * Source: the owner's draft of components/kokonutui/switch-button.tsx (React, Tailwind, View Transitions).
 *
 * The motion of the theme control (theme-switch.tsx): the icon parts' morph from their drawn pose and the circle reveal
 * of the new theme. Departures from the draft are listed in theme-switch.tsx and docs/design/ui-system.md.
 */
import { flushSync } from "preact/compat";
import { skipBy } from "../../shared/motion/animate";
import { prefersReducedMotion } from "../../shared/motion/reduced-motion";
import { motionMilliseconds } from "../../shared/ui/motion-timing";

const ANIMATED = ["opacity", "scale", "translate"] as const;
const REVEALING = "data-theme-reveal";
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

let revealing = false;

/**
 * The page is a picture while the new theme spreads, so a pointer rests on nothing and the icon under it would drop its
 * pose and take it again afterwards. It is held until the reveal has ended and the pointer moves: only then does the
 * browser know again what is under it. Returns the way to let go.
 */
function holdPose(button: HTMLElement): () => void {
  if (!button.matches(":hover")) return () => undefined;
  button.setAttribute(HELD, "");
  return () => {
    const release = (): void => {
      button.removeAttribute(HELD);
    };
    window.addEventListener("pointermove", release, { once: true });
  };
}

/**
 * Spreads the new theme from the button as a circle; without view transitions, or with reduced motion, it switches at
 * once. Everything is read before the change: inside it only `apply` runs, with the page's colour transitions held
 * off, and the circle is drawn by the compositor where the browser can (Chromium; elsewhere on an idle main thread).
 */
export function revealFrom(button: HTMLElement, apply: () => void): void {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion() || revealing || inViewTransition()) {
    apply();
    return;
  }
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  // It grows out of the button itself, so the first frame already shows where it comes from.
  const start = Math.min(box.width, box.height) / 2;
  const duration = motionMilliseconds(token("--time-reveal"));
  const easing = token("--ease-morph");
  const root = document.documentElement;
  root.setAttribute(REVEALING, "");
  if (dropsBackdropInTransitions()) root.setAttribute(BLURLESS, "");
  revealing = true;
  const letGo = holdPose(button);
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(() => {
      root.setAttribute(QUIET, "");
      flushSync(apply);
    });
  } catch {
    root.removeAttribute(REVEALING);
    root.removeAttribute(QUIET);
    root.removeAttribute(BLURLESS);
    revealing = false;
    letGo();
    apply();
    return;
  }
  skipBy(transition, duration);
  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(${String(start)}px at ${String(x)}px ${String(y)}px)`,
            `circle(${String(radius)}px at ${String(x)}px ${String(y)}px)`,
          ],
        },
        { duration, easing, pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      // Skipped, for example by a page change starting its own transition; the theme is already applied.
    });
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      root.removeAttribute(REVEALING);
      root.removeAttribute(QUIET);
      root.removeAttribute(BLURLESS);
      revealing = false;
      letGo();
    });
}
