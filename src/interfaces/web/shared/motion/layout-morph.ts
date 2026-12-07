import { flushSync } from "preact/compat";
import { skipBy } from "./animate";
import { motionMilliseconds } from "../ui/motion-timing";
import {
  type Box,
  type Surface,
  arriveRules,
  clearOf,
  glassHelpers,
  glassRules,
  leaveRules,
  morphRules,
  surfaceOf,
} from "./layout-morph-frames";
import { prefersReducedMotion } from "./reduced-motion";

/**
 * The parts a change of the page's width morphs on their own: the sidebar, the toolbar and its controls, the notices
 * above the page, the page's sections and the cards a section lays out in its own grid (the holdings beside their
 * rail, for one). A table is one part with its card: its rows and columns are never captured on their own.
 */
const GLIDE_PARTS = [
  ".main-nav",
  ".topbar",
  ".topbar-controls",
  ".content-inner > :not(main, .topbar)",
  "#main-content > :is(.dash, .screen, .account, .import) > *",
  "#main-content > :is(.dash, .screen) > * > :is(.card, [class*='cell-'])",
  "#main-content > .route-frame > .import > *",
].join(", ");

/**
 * How much of the change a part leaving takes to fade out where it was. A part that moves fades out over this share of
 * what is left once its arrival starts, so the two dissolve into each other in place and its place is never empty.
 */
const LEAVE = 0.5;
/**
 * How far through the change a part arriving starts: at the earliest a little after the change begins when parts are
 * moving, and at the latest before the change is half over, waiting for a box passing over its spot only so long.
 */
const OVERLAP = 0.15;
const LATEST = 0.45;

/** A part named for the change: its box before it, and the element that draws its surface, if any. */
interface Named {
  readonly part: HTMLElement;
  readonly name: string;
  readonly before: Box;
  readonly surface: Surface | null;
  /** Not seen before the change, such as the closed sidebar: it travels in rather than fading. */
  readonly unseen: boolean;
}

let gliding: ViewTransition | null = null;
let named: HTMLElement[] = [];
/** The boxes added for the change that draw a glass part's shadow and edge (glassRules), by the part's name. */
const helpers = new Map<string, HTMLElement[]>();
/** The parts whose surface is drawn by their clip, and what holds it away from them. */
const stripped = new Map<HTMLElement, Animation>();
/** The parts' rules, written once per change. Made and adopted ahead of the first change, so it starts warm. */
let sheet: CSSStyleSheet | null = null;
/** Called once a layout morph has been drawn, so the window's watcher records the page where it now is. */
const afterGlide = new Set<() => void>();

function warm(): CSSStyleSheet | null {
  if (sheet !== null) return sheet;
  try {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch {
    sheet = null;
  }
  return sheet;
}

/** Whether a layout morph is being drawn now. */
export function isGliding(): boolean {
  return gliding !== null;
}

/** Calls `listener` each time a layout morph has been drawn. Returns the way to stop. */
export function onGlideEnd(listener: () => void): () => void {
  afterGlide.add(listener);
  return () => {
    afterGlide.delete(listener);
  };
}

/**
 * Whether this browser draws the morph smoothly: the one switch for it. Blink and WebKit draw it; Gecko, recognised by
 * its own `-moz-` properties, was measured drawing 5 to 10 of its 27 frames with gaps up to 275ms, so it changes at
 * once, as with reduced motion. Headless WebKit draws no new picture for a named part, so WebKit is judged in real
 * Safari by the owner.
 */
function drawsMorph(): boolean {
  return !(typeof CSS !== "undefined" && CSS.supports("-moz-appearance", "none"));
}
if (typeof document !== "undefined" && typeof document.startViewTransition === "function" && drawsMorph()) warm();

function inView(box: DOMRectReadOnly): boolean {
  return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
}

/**
 * A box where its picture lines up with the page drawn after the morph, as nearly as one place can. Chromium draws text
 * on whole device pixels down the page and draws a part's picture without the part's own fraction of a pixel, so placed
 * where the part is, its lines of text jumped a device pixel as the morph ended. Each line rounds on its own, so no one
 * place lines them all up: taking the next whole pixel down when the part lies up to half a pixel below a whole one, and
 * that whole one when it lies further, left 14 parts a pixel out across six widths and scroll positions measured on the
 * Portfolio page, against 32 as placed. Across the page, text is placed smoothly, so the left edge is kept as it is.
 */
const boxOf = (rect: DOMRectReadOnly): Box => {
  const ratio = devicePixelRatio;
  const device = rect.top * ratio;
  const top = device - Math.floor(device) > 0.5 ? Math.floor(device) : Math.ceil(device);
  return { left: rect.left, top: top / ratio, width: rect.width, height: rect.height };
};

/**
 * The parts to morph: those drawn in the window now. One read of their boxes, before anything changes; a part out of
 * view is left in the page's own picture, so the transition captures only what can be seen.
 */
export function glideParts(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(GLIDE_PARTS)].filter((part) =>
    inView(part.getBoundingClientRect()),
  );
}

/**
 * Whether a part changed its place in the arrangement rather than only its size: it moved to another row, or across
 * more than half of its own width. Such a part does not travel across the
 * others: it fades out where it was and in where it lands.
 */
export function rearranged(before: Box, after: Box): boolean {
  const across = Math.min(before.left + before.width, after.left + after.width) - Math.max(before.left, after.left);
  return (
    Math.abs(after.top - before.top) > Math.min(before.height, after.height) / 2 ||
    across < Math.min(before.width, after.width) / 2
  );
}

const same = (one: DOMRectReadOnly, other: DOMRectReadOnly): boolean =>
  Math.abs(one.left - other.left) <= 1 &&
  Math.abs(one.top - other.top) <= 1 &&
  Math.abs(one.width - other.width) <= 1 &&
  Math.abs(one.height - other.height) <= 1;

/**
 * The surface a part shows: its own, or that of the one child in the flow filling it, such as the card a grid cell holds. The
 * element that draws it is marked, so while the morph runs it draws only its content and the morphing box draws the
 * surface (shared/ui/motion/arrival.css).
 */
function surfaceFor(part: HTMLElement, marked: HTMLElement[]): Surface | null {
  let element = part;
  for (;;) {
    const surface = surfaceOf(getComputedStyle(element));
    if (surface !== null) {
      marked.push(element);
      return surface;
    }
    // A child out of the flow, such as a heading kept only for screen readers, does not draw the part.
    const drawn = [...element.children].filter((child) => !/^(absolute|fixed)$/.test(getComputedStyle(child).position));
    const only = drawn.length === 1 ? drawn[0] : null;
    if (!(only instanceof HTMLElement) || !same(element.getBoundingClientRect(), only.getBoundingClientRect()))
      return null;
    element = only;
  }
}

function name(part: HTMLElement, value: string): void {
  part.style.setProperty("view-transition-name", value);
  if (!named.includes(part)) named.push(part);
}

/** Whether a part is not seen, such as the closed sidebar: transparent, hidden or outside the window. */
function unseen(part: HTMLElement, box: DOMRectReadOnly): boolean {
  const style = getComputedStyle(part);
  return style.opacity === "0" || style.visibility === "hidden" || box.right <= 0 || box.left >= window.innerWidth;
}

/**
 * Commits a change that makes the page a different width, such as the sidebar opening or closing, as one change of
 * layout drawn through a same-document view transition (shared/ui/motion/arrival.css). The page is laid out once at
 * its new width, so charts draw once at their final size. Each part on screen is captured on its own, and only its
 * new picture is drawn, at its own size and pinned to its top left corner, never stretched: its box travels from
 * where it was to where it lands and its clip grows or shrinks from its old size to its new one, on the compositor,
 * drawing the part's own surface as it goes. A part not seen after the change, such as the sidebar closing, shows its
 * old picture instead and travels out. A part that changes row or column fades out where it was and in where it lands,
 * beneath the others, so no card crosses another; one that comes into view fades in where it lands. Names exist only
 * for the change. A second change while one is drawn finishes the first at once. Reduced motion, a hidden page, a browser without view transitions and one that cannot keep the morph
 * on the frame rate (drawsMorph) change at once.
 */
export function glideLayout(commit: () => void): void {
  // A change still being drawn ends at once, and its parts lose their names before this one names its own.
  gliding?.skipTransition();
  unname();
  if (
    prefersReducedMotion() ||
    document.hidden ||
    typeof document.startViewTransition !== "function" ||
    !drawsMorph()
  ) {
    commit();
    return;
  }
  const root = document.documentElement;
  const marked: HTMLElement[] = [];
  let count = 0;
  const next = (): string => `glide-${String((count += 1))}`;
  // Every read happens first, before anything changes, and every write after: reading between writes would lay the
  // page out again for each part.
  const plan = glideParts().map((part) => {
    const rect = part.getBoundingClientRect();
    return { part, before: boxOf(rect), surface: surfaceFor(part, marked), unseen: unseen(part, rect) };
  });
  const parts: Named[] = plan.map((entry) => ({ ...entry, name: next() }));
  for (const entry of parts) name(entry.part, entry.name);
  for (const entry of parts) if (entry.surface !== null && entry.surface.backdrop !== "none") help(entry);
  root.setAttribute("data-layout-glide", "");
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(() => {
      // The old pictures are captured, and that frame is drawn on screen, before this runs: a surface taken away any
      // earlier is seen gone for a frame, the whole page flashing bare. A part that leaves shows its old picture,
      // which carries its own surface (layout-morph-frames.ts).
      flushSync(commit);
      strip(marked);
      settle(parts, next);
    });
  } catch {
    unname();
    commit();
    return;
  }
  gliding = transition;
  // Every part arrives within the page time (layout-morph-frames.ts), its delay included.
  skipBy(transition, motionMilliseconds(getComputedStyle(root).getPropertyValue("--time-page")));
  transition.ready.catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (gliding !== transition) return;
      gliding = null;
      unname();
      for (const listener of afterGlide) listener();
    });
}

/** An empty box on the window over a glass part, named so its helper morphs with it (glassRules). */
function help(entry: Named): void {
  const names = glassHelpers(entry.name);
  const boxes = [names.shade, names.edge].map((value) => {
    const helper = document.createElement("div");
    helper.setAttribute("aria-hidden", "true");
    helper.style.cssText = "position: fixed; margin: 0; pointer-events: none; contain: strict;";
    place(helper, entry.before);
    document.body.append(helper);
    name(helper, value);
    return helper;
  });
  helpers.set(entry.name, boxes);
}

function place(helper: HTMLElement, box: Box): void {
  helper.style.left = `${String(box.left)}px`;
  helper.style.top = `${String(box.top)}px`;
  helper.style.width = `${String(box.width)}px`;
  helper.style.height = `${String(box.height)}px`;
}

/**
 * After the change is committed: one read of the new layout, which the transition would make anyway to capture it,
 * then every part's rules in one write.
 */
function settle(parts: readonly Named[], next: () => string): void {
  // Reads first: the new boxes, whether each part is still seen, and the parts that came into view.
  const marked: HTMLElement[] = [];
  const placed = parts.map((entry) => {
    const rect = entry.part.getBoundingClientRect();
    return { ...entry, after: boxOf(rect), hidden: unseen(entry.part, rect) };
  });
  const arriving = glideParts()
    .filter((part) => !named.includes(part))
    .map((part) => ({ part, box: boxOf(part.getBoundingClientRect()), surface: surfaceFor(part, marked) }));
  // The curve every box morphs on, read once: a part arriving waits until the boxes passing over its spot have gone.
  const curve = (
    getComputedStyle(document.documentElement)
      .getPropertyValue("--ease-morph")
      .match(/-?[\d.]+/g) ?? []
  ).map(Number);
  const rules: string[] = [];
  /** The glass parts whose helpers draw their shadow and edge. */
  const drawn = new Set<string>();
  const movers: { readonly before: Box; readonly after: Box }[] = [];
  const arrivals: {
    readonly part: HTMLElement;
    readonly box: Box;
    readonly surface: Surface | null;
    readonly moved: boolean;
    /** For a part that moves: its old name and box, where it fades out as it fades in where it lands. */
    readonly was?: string;
    readonly before?: Box;
  }[] = [];
  // A part inside a glass part, such as the toolbar's controls, is drawn above it and its helpers, as on the page,
  // whether it morphs, leaves or arrives: beneath them, the toolbar's surface would hide it until the morph ends.
  const inside = (part: HTMLElement): boolean =>
    placed.some((other) => other.part !== part && helpers.has(other.name) && other.part.contains(part));
  const above = (value: string): string => `:root[data-layout-glide]::view-transition-group(${value}) { z-index: 6; }`;
  for (const { part, name: was, before, after, surface, hidden, unseen: wasUnseen } of placed) {
    if (after.width === 0 || after.height === 0) {
      // A part taken out of the page fades where it was.
      rules.push(...leaveRules(was, surface, before, LEAVE));
      if (inside(part)) rules.push(above(was));
    } else if (!hidden && !wasUnseen && rearranged(before, after)) {
      // A part that changes row or column does not cross the others: it fades out where it was under its old name
      // and fades in where it lands under a new one, beneath the parts that morph, the two fades overlapping so its
      // place is never empty.
      arrivals.push({ part, box: after, surface, moved: true, was, before });
    } else {
      rules.push(...morphRules({ name: was, before, after, surface, shows: hidden ? "old" : "new", under: false }));
      movers.push({ before, after });
      if (inside(part)) rules.push(above(was));
      const glass = helpers.get(was);
      if (glass !== undefined && surface !== null && !hidden) {
        for (const helper of glass) place(helper, after);
        rules.push(...glassRules(was, before, after, surface));
        drawn.add(was);
      }
    }
  }
  arrivals.push(...arriving.map((entry) => ({ ...entry, moved: false })));
  const leaving = arrivals.some(({ moved }) => moved);
  for (const { part, box, surface, moved, was, before } of arrivals) {
    // A part fades in once nothing passes over its spot, and a part that moves fades out where it was from the same
    // moment, the two dissolving into each other, so neither spot is empty while it waits.
    const from = Math.min(LATEST, Math.max(leaving || moved ? OVERLAP : 0, clearOf(box, movers, curve)));
    if (was !== undefined && before !== undefined)
      rules.push(...leaveRules(was, surface, before, (1 - from) * LEAVE, from));
    const arrival = next();
    name(part, arrival);
    rules.push(...arriveRules(arrival, surface, box, from));
    if (inside(part)) rules.push(...[was, arrival].flatMap((value) => (value === undefined ? [] : [above(value)])));
  }
  // A glass part that does not morph into a new picture shows its own: its helpers draw nothing.
  for (const [part, boxes] of helpers) {
    if (drawn.has(part)) continue;
    for (const helper of boxes) {
      const value = helper.style.getPropertyValue("view-transition-name");
      rules.push(`:root[data-layout-glide]::view-transition-group(${value}) { animation: none; opacity: 0; }`);
    }
  }
  strip(marked);
  warm()?.replaceSync(rules.join("\n"));
}

/** Takes the names off the parts of the last change, and the page's mark that one is drawn. */
function unname(): void {
  for (const part of named) part.style.removeProperty("view-transition-name");
  named = [];
  for (const boxes of helpers.values()) for (const helper of boxes) helper.remove();
  helpers.clear();
  // Each surface comes back as it was, at once.
  for (const hold of stripped.values()) hold.cancel();
  stripped.clear();
  if (sheet !== null && sheet.cssRules.length > 0) sheet.replaceSync("");
  document.documentElement.removeAttribute("data-layout-glide");
}

/** Nothing of a surface: its background, edge, shadow and glass. Held on the part for the whole morph. */
const BARE: Keyframe = {
  backgroundColor: "transparent",
  backgroundImage: "none",
  borderColor: "transparent",
  boxShadow: "none",
  backdropFilter: "none",
};

/**
 * Takes each part's surface away while its clip draws it, so the part itself, live and in its picture, draws only its
 * content. It is held by a paused animation rather than a style: a value an animation sets never starts the part's own
 * colour transitions, going or coming back, so the surface is never seen fading out under the clip's copy or fading
 * back in after the morph. WebKit, given a style instead, faded it back in from nothing.
 */
function strip(parts: readonly HTMLElement[]): void {
  for (const part of parts) {
    if (stripped.has(part) || typeof part.animate !== "function") continue;
    const hold = part.animate([BARE, BARE], { duration: 1, fill: "both" });
    hold.pause();
    stripped.set(part, hold);
  }
}
