import { createMotion, endBy } from "./animate";
import { isSliding, onSlideEnd } from "./sidebar-slide";
import { onReducedMotionChange, prefersReducedMotion } from "./reduced-motion";
import { motionMilliseconds } from "../ui/motion-timing";

/** Where a card is laid out, without any transform it is drawn with. */
export interface LaidOut {
  readonly left: number;
  readonly top: number;
}

/** Where a card is laid out and the size of its box, without any transform it is drawn with. */
export interface Placed extends LaidOut {
  readonly width: number;
  readonly height: number;
  /** Where it starts across the box that arranges it, and how much of that box's width it takes, as fractions. */
  readonly across: number;
  readonly share: number;
}

/**
 * How far a card jumped between two drawn frames when its arrangement changed, or null when it only glided. While the
 * page widens or narrows the cards slide sideways a little each frame and move down or up as text rewraps; a grid that
 * changes its number of columns at a breakpoint moves a card much further in one frame than either.
 */
export function arrangementJump(before: LaidOut, after: LaidOut): { readonly x: number; readonly y: number } | null {
  const x = after.left - before.left;
  const y = after.top - before.top;
  return Math.abs(y) > 24 || Math.abs(x) > 64 ? { x, y } : null;
}

/** How a part moved between two drawn frames, and whether its arrangement changed. */
export interface PlaceJump {
  readonly x: number;
  readonly y: number;
  /** It changed column or width, which only a different arrangement does; moving down alone can be text rewrapping. */
  readonly rearranged: boolean;
}

/**
 * A part that a breakpoint moved in one frame: how far, and whether it was rearranged. Null when it only glided or
 * stayed. Size alone never counts: a part that only became wider or narrower is drawn at its new size at once, because
 * a card is a size container and answers to its own width on every frame.
 */
export function placeJump(before: Placed, after: Placed): PlaceJump | null {
  const moved = arrangementJump(before, after);
  // A different arrangement moves a part to another column or changes how much of its row it takes; a page that is
  // only wider or narrower keeps every part's place and share, however far it moved.
  const rearranged = Math.abs(after.across - before.across) > 0.15 || Math.abs(after.share - before.share) > 0.15;
  if (moved === null) return null;
  return { x: moved.x, y: moved.y, rearranged };
}

const motion = createMotion();

/** Each part being carried, with the place its carry was measured against. */
const carries = new Map<HTMLElement, { readonly animation: Animation; laid: LaidOut }>();
/** The follows added to carries, ended together with them. */
const follows = new Set<Animation>();

/** How far a carried part is drawn from where it is laid out, its slide and the follows added to it together. */
function drawnOffset(part: HTMLElement): {
  readonly x: number;
  readonly y: number;
} {
  const style = getComputedStyle(part);
  const matrix = /^matrix\(([^)]*)\)/.exec(style.transform)?.[1]?.split(",").map(Number);
  const [x = 0, y = 0] = (style.translate === "none" ? "" : style.translate).split(" ").map(Number.parseFloat);
  return { x: (matrix?.[4] ?? 0) + (x || 0), y: (matrix?.[5] ?? 0) + (y || 0) };
}

const PAGE_ROOTS = "#main-content > :is(.dash, .screen, .account, .import), #main-content > .route-frame > .import";
/** What stands above the page and lines up with its cards: the header and the notices. They ride with the page, whole. */
const ABOVE_PAGE = ".content-inner > :not(#main-content, .shell-footer)";
/** The navigation, a sidebar on one side of the shell's breakpoint and a bar at the foot of the window on the other. */
const NAVIGATION = ".main-nav";
/** Parts never searched for arranged children: their rows and marks have motion of their own. */
const UNARRANGED = new Set(["TABLE", "svg", "CANVAS", "SELECT"]);
/** A part out of sight that waits for a window resize to end: it has its place, and what is in it has none (hold-unseen.ts). */
const WAITING = "[data-waiting]";
/** How long the page keeps its size before a change of its content is over, in milliseconds. */
const STILL_MS = 120;
const DEPTH = 4;
const MOST = 400;

/**
 * Where `node` is laid out: its own offset plus its offset parent's, all the way up. A pass over many parts shares one
 * `memo`, so each element up the chain is read once however many parts sit under it, not once per part.
 */
function origin(node: HTMLElement, memo: Map<HTMLElement, LaidOut> = new Map()): LaidOut {
  const known = memo.get(node);
  if (known !== undefined) return known;
  const above = node.offsetParent as HTMLElement | null;
  const base = above === null ? { left: 0, top: 0 } : origin(above, memo);
  // The header sticks to the window, so its own offset says how far the page is scrolled and not where it stands.
  const top = node.matches(".topbar") ? 0 : node.offsetTop;
  const here = { left: base.left + node.offsetLeft, top: base.top + top };
  memo.set(node, here);
  return here;
}

/**
 * Where a part is laid out, and its place and share across what arranges it: its parent, or for a page's own root,
 * the window, so the shell's own breakpoint (the sidebar becoming a drawer) counts as a rearrangement too.
 */
function placed(part: HTMLElement, memo: Map<HTMLElement, LaidOut>): Placed {
  const { left, top } = origin(part, memo);
  const parent = part.parentElement;
  const root = parent === null || part.matches(PAGE_ROOTS) || part.matches(NAVIGATION);
  const start = root ? 0 : origin(parent, memo).left;
  const span = Math.max(1, root ? document.documentElement.clientWidth : parent.clientWidth);
  const width = part.offsetWidth;
  return {
    left,
    top,
    width,
    height: part.offsetHeight,
    across: (left - start) / span,
    share: width / span,
  };
}

/**
 * Every part a grid or flex layout places on the current page: the page itself, its sections, and inside them each
 * child of a grid or flex container a few levels down, such as a figure grid in a card or a toolbar that stacks on
 * phones.
 */
export function arrangedParts(): HTMLElement[] {
  const found = [...document.querySelectorAll<HTMLElement>(`${NAVIGATION}, ${ABOVE_PAGE}`)];
  const visit = (parent: Element, depth: number, arranges: boolean): void => {
    for (const child of parent.children) {
      if (found.length >= MOST || !(child instanceof HTMLElement)) continue;
      if (arranges) found.push(child);
      if (depth >= DEPTH || UNARRANGED.has(child.tagName) || child.children.length === 0) continue;
      if (child.matches(WAITING)) continue;
      const { display, contentVisibility } = getComputedStyle(child);
      // A group of a long list is one column, and looking into one that is out of sight makes the browser lay it out.
      if (contentVisibility === "auto") continue;
      visit(child, depth + 1, display.includes("grid") || display.includes("flex"));
    }
  };
  for (const root of document.querySelectorAll<HTMLElement>(PAGE_ROOTS)) {
    found.push(root);
    visit(root, 0, true);
  }
  return found;
}

/** The page itself or one of its sections: the parts the shell's own changes move. */
function isSection(part: HTMLElement): boolean {
  return part.matches(PAGE_ROOTS) || part.parentElement?.matches(PAGE_ROOTS) === true;
}

/** Where each part is laid out now. */
export function placesOf(parts: readonly HTMLElement[]): Map<HTMLElement, Placed> {
  const memo = new Map<HTMLElement, LaidOut>();
  return new Map(parts.map((part) => [part, placed(part, memo)]));
}

function layerTiming(): { readonly duration: number; readonly easing: string } {
  const style = getComputedStyle(document.documentElement);
  return {
    duration: motionMilliseconds(style.getPropertyValue("--time-layer")),
    // It leaves slowly: on a curve that starts fast, a first picture 60 ms late showed a card already four fifths of the way.
    easing: style.getPropertyValue("--ease-morph").trim(),
  };
}

function endFollows(part: HTMLElement): void {
  for (const follow of follows) {
    if ((follow.effect as KeyframeEffect | null)?.target !== part) continue;
    follow.cancel();
    follows.delete(follow);
  }
}

/** Marks the document while a part is carried, so the shell cuts what comes in from beyond its side, and only then. */
function sayCarrying(): void {
  const running = [...carries.values()].some((carry) => carry.animation.playState === "running");
  document.documentElement.toggleAttribute("data-carrying", running);
}

/**
 * Carries every part that jumped since `places` was recorded from where it was to where it now sits, and records the
 * new places. Only a change that rearranged some part (a breakpoint) moves anything: then the parts it pushed down are
 * carried too, while text rewrapping on an ordinary frame of a resize moves nothing. A part inside one that jumped
 * travels with it. A part is carried by one slide and nothing else: it is drawn at its new size from the first frame,
 * never opened from its old one, and nothing is added to the slide once it is playing. Returns how many parts it moved.
 */
export function carryJumps(places: Map<HTMLElement, Placed>): number {
  const jumped: { readonly part: HTMLElement; readonly jump: PlaceJump }[] = [];
  const memo = new Map<HTMLElement, LaidOut>();
  for (const [part, before] of places) {
    if (!part.isConnected) continue;
    if (part.parentElement?.closest(WAITING)) {
      places.delete(part);
      continue;
    }
    const now = placed(part, memo);
    places.set(part, now);
    const jump = placeJump(before, now);
    if (jump !== null) jumped.push({ part, jump });
  }
  if (!jumped.some(({ jump }) => jump.rearranged)) return 0;
  const timing = layerTiming();
  let moved = 0;
  for (const { part, jump } of jumped) {
    if (part.matches(NAVIGATION)) {
      // It does not travel from the side of the window to its foot: it comes in at its new place.
      if (jump.rearranged) motion.play(part, [{ opacity: 0 }, {}], timing);
      continue;
    }
    if (jumped.some((other) => other.part !== part && other.part.contains(part))) continue;
    // Crossed back midway, the part is not where it was laid out but where its slide had brought it: the way back starts
    // there, and the follows of the slide it replaces end with it.
    const state = carries.get(part)?.animation.playState;
    const running = state === "running" || state === "paused";
    const drawn = running ? drawnOffset(part) : { x: 0, y: 0 };
    if (running) endFollows(part);
    const x = drawn.x - jump.x;
    const y = drawn.y - jump.y;
    const animation = motion.play(
      part,
      [{ transform: `translate(${String(x)}px, ${String(y)}px)` }, { transform: "none" }],
      timing,
    );
    if (animation !== null) {
      carries.set(part, { animation, laid: origin(part) });
      for (const end of ["finish", "cancel"] as const) animation.addEventListener(end, sayCarrying);
    }
    moved += 1;
  }
  sayCarrying();
  return moved;
}

/**
 * Keeps each carry on course when the layout under it settles after the change: a chart that keeps its old height for
 * one frame, for example, moves every section below it again a frame later. The part stays drawn where it is, and the
 * difference eases out over the rest of the carry, added to it. This is the only thing added to a slide, and it is
 * measured against the layout, never against what is drawn, so it cannot chase its own movement.
 */
export function followCarries(): void {
  for (const [part, carry] of carries) {
    const timing = carry.animation.effect?.getComputedTiming();
    const remaining = Number(timing?.endTime ?? 0) - Number(timing?.localTime ?? 0);
    if (!part.isConnected || carry.animation.playState !== "running" || remaining <= 0) {
      carries.delete(part);
      continue;
    }
    const laid = origin(part);
    const x = carry.laid.left - laid.left;
    const y = carry.laid.top - laid.top;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
    carry.laid = laid;
    const follow = part.animate([{ translate: `${String(x)}px ${String(y)}px` }, { translate: "0px 0px" }], {
      duration: remaining,
      easing: layerTiming().easing,
      composite: "add",
    });
    endBy(follow, remaining);
    follows.add(follow);
    follow.addEventListener("finish", () => follows.delete(follow));
  }
}

/** Ends every carry and every follow added to one at once, each part at rest where it is laid out. A carry plays without a fill and leaves nothing on the part. */
export function finishCarries(): void {
  for (const animation of [...follows, ...[...carries.values()].map((carry) => carry.animation)]) {
    if (animation.playState === "running" || animation.playState === "paused") animation.finish();
  }
  follows.clear();
  carries.clear();
  sayCarrying();
}

/**
 * Carries the page's parts across a breakpoint when the window or device changes width, such as a window dragged past
 * a column count or a tablet turned, instead of letting them jump to their new rows and columns. Charts redraw at the
 * new width in the same frame (presentation/charts/sizing/use-chart-size.ts), so no layout hold is announced. Where every
 * part is laid out is recorded on every frame that changes the width. A change of content, a page change included, is
 * recorded once, when the page has kept its size for a moment: a card that eases to its height changes it on every
 * frame, and measuring the whole page each time cost more than drawing it. A breakpoint crossed during a sidebar slide while the page stands at its top. Reduced motion and a
 * hidden page leave the change at once, and turning reduced motion on ends any carry under way. Returns the way to stop
 * watching.
 */
export function watchArrangement(): () => void {
  let width = document.documentElement.clientWidth;
  let places = new Map<HTMLElement, Placed>();
  // The page and its sections are watched as well as the window: the page may scroll inside the shell, so a section
  // growing, such as a chart taking its height, need not change the size of the document.
  const sections = new Set<Element>();
  /** The page has kept its size since its content changed, so the next answer of the observer records it. */
  let still = false;
  let waiting = 0;
  // Only ever called from the observer, after layout: reading where everything is forces no extra style or layout
  // work, which would otherwise start transitions earlier than the page's own next frame.
  const record = (): void => {
    clearTimeout(waiting);
    still = false;
    const parts = arrangedParts();
    places = placesOf(parts);
    for (const section of sections) {
      if (section.isConnected) continue;
      observer.unobserve(section);
      sections.delete(section);
    }
    for (const part of parts) {
      if (sections.has(part) || !isSection(part)) continue;
      observer.observe(part);
      sections.add(part);
    }
  };
  const resized = (): void => {
    // Reduced motion carries nothing, so it measures nothing either.
    if (prefersReducedMotion()) return;
    // A sidebar slide changes the room every frame, and the cards ride along as real layout. Only a breakpoint on the way,
    // which moves a card to another column in one frame, is carried, and only at the top of the page. Further down the
    // browser itself holds what is being read in its place while the page above it changes height. A carry would move
    // it away from there, and Chrome stops holding the place while a transform around it changes. So the places are
    // forgotten for the rest of that slide. The page is recorded afresh when it has ended.
    if (isSliding()) {
      if (window.scrollY > 0) places.clear();
      else if (!document.hidden) carryJumps(places);
      return;
    }
    const now = document.documentElement.clientWidth;
    if (now !== width) {
      width = now;
      if (!document.hidden) carryJumps(places);
      record();
      return;
    }
    // A change of content: keep running carries on course as the layout settles under them.
    followCarries();
    // A page that has just opened has no places yet, and the sidebar can be pressed at once.
    const known = [...sections].some((section) => section.isConnected);
    if (still || !known) {
      record();
      return;
    }
    clearTimeout(waiting);
    waiting = window.setTimeout(() => {
      still = true;
      // Watched anew, the observer answers once more, after the layout of the next frame.
      observer.unobserve(document.body);
      observer.observe(document.body);
    }, STILL_MS);
  };
  const observer = new ResizeObserver(resized);
  observer.observe(document.documentElement);
  observer.observe(document.body);
  const stopFollowing = onSlideEnd(record);
  const stopListening = onReducedMotionChange((reduced) => {
    if (reduced) finishCarries();
  });
  return () => {
    clearTimeout(waiting);
    stopListening();
    observer.disconnect();
    stopFollowing();
  };
}
