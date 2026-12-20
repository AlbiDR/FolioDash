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

/** How a part changed between two drawn frames, when it moved by a jump or its arrangement changed. */
export interface PlaceJump {
  readonly x: number;
  readonly y: number;
  /** How much wider and taller it became when it gained a column's width; it is revealed from its old size. */
  readonly wider: number;
  readonly taller: number;
  /** It changed column or width, which only a different arrangement does; moving down alone can be text rewrapping. */
  readonly rearranged: boolean;
}

/**
 * A part that a breakpoint changes in one frame: how far it moved, how much it grew, and whether it was rearranged.
 * Null when it only glided. Height alone never counts, because text rewrapping changes it a little on every frame.
 */
export function placeJump(before: Placed, after: Placed): PlaceJump | null {
  const moved = arrangementJump(before, after);
  const widthChange = after.width - before.width;
  // A different arrangement moves a part to another column or changes how much of its row it takes; a page that is
  // only wider or narrower keeps every part's place and share, however far it moved.
  const rearranged = Math.abs(after.across - before.across) > 0.15 || Math.abs(after.share - before.share) > 0.15;
  if (moved === null && !rearranged) return null;
  const wider = rearranged && widthChange > 64 ? widthChange : 0;
  return {
    x: moved?.x ?? 0,
    y: moved?.y ?? 0,
    wider,
    taller: wider > 0 ? Math.max(0, after.height - before.height) : 0,
    rearranged,
  };
}

const motion = createMotion();

/** Each part being carried, with the place its carry was measured against. */
const carries = new Map<HTMLElement, { readonly animation: Animation; laid: LaidOut }>();

/** The page roots whose sections arrive in shared/ui/motion/arrival.css: the arranged parts start under these. */
/** One frame at 60 Hz: the most a carry advances between two drawn frames. */
const FRAME = 1000 / 60;
/** A paced animation: its length, when it began, the time it was last drawn at and the time it may still take back. */
interface Pace {
  readonly length: number;
  readonly begun: number;
  drawn: number;
  left: number;
}
/** The carries playing now, and the follows added to them, kept on pace with the frames actually drawn. */
const paced = new Map<Animation, Pace>();
let pacing = false;

/**
 * Keeps `animation` from skipping ahead: a frame that took long to draw, such as the one in which the page lays out at
 * its new width and its charts redraw on a slow device, would otherwise move a part most of its way at once, which is
 * the jump the carry exists to avoid. The time such a frame lost beyond one frame is taken back, from every paced
 * animation alike so a carry and its follow stay together. An animation takes back at most `budget`, its own length,
 * so where every frame is slow, as on a throttled or busy machine, it still arrives within twice its length instead of
 * crawling one frame's worth at a time and leaving the page drawn out of place. One frame longer than the whole
 * animation ends it before the next is drawn, so an animation that such a frame ended is set going again from where it
 * was last drawn, within the same two lengths.
 */
function pace(animation: Animation, length: number): void {
  paced.set(animation, { length, begun: performance.now(), drawn: 0, left: length });
  if (pacing) return;
  pacing = true;
  let last = performance.now();
  const step = (now: number): void => {
    const elapsed = now - last;
    const lost = elapsed - FRAME;
    last = now;
    for (const [each, kept] of paced) {
      const time = each.currentTime;
      if (each.playState === "finished" && lost > FRAME && now - kept.begun < 2 * kept.length) {
        const back = Math.min(lost, kept.left);
        const resumed = kept.drawn + elapsed - back;
        if (resumed < kept.length) {
          each.currentTime = resumed;
          kept.drawn = resumed;
          kept.left -= back;
          continue;
        }
      }
      if (each.playState !== "running") {
        paced.delete(each);
        continue;
      }
      if (typeof time !== "number") continue;
      const back = lost > FRAME ? Math.min(lost, kept.left, time) : 0;
      if (back > 0) each.currentTime = time - back;
      kept.drawn = time - back;
      kept.left -= back;
    }
    if (paced.size === 0) {
      pacing = false;
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const PAGE_ROOTS = "#main-content > :is(.dash, .screen, .account, .import), #main-content > .route-frame > .import";
/** Parts never searched for arranged children: their rows and marks have motion of their own. */
const UNARRANGED = new Set(["TABLE", "svg", "CANVAS", "SELECT"]);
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
  const here = { left: base.left + node.offsetLeft, top: base.top + node.offsetTop };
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
  const root = parent === null || part.matches(PAGE_ROOTS);
  const start = root ? 0 : origin(parent, memo).left;
  const span = Math.max(1, root ? document.documentElement.clientWidth : parent.clientWidth);
  const width = part.offsetWidth;
  return { left, top, width, height: part.offsetHeight, across: (left - start) / span, share: width / span };
}

/**
 * Every part a grid or flex layout places on the current page: the page itself, its sections, and inside them each
 * child of a grid or flex container a few levels down, such as a figure grid in a card or a toolbar that stacks on
 * phones.
 */
export function arrangedParts(): HTMLElement[] {
  const found: HTMLElement[] = [];
  const visit = (parent: Element, depth: number, arranges: boolean): void => {
    for (const child of parent.children) {
      if (found.length >= MOST || !(child instanceof HTMLElement)) continue;
      if (arranges) found.push(child);
      if (depth >= DEPTH || UNARRANGED.has(child.tagName) || child.children.length === 0) continue;
      const display = getComputedStyle(child).display;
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
    easing: style.getPropertyValue("--ease-settle").trim(),
  };
}

/**
 * Carries every part that jumped since `places` was recorded from where it was to where it now sits, and records the
 * new places. Only a change that rearranged some part (a breakpoint) moves anything: then the parts it pushed down are
 * carried too, while text rewrapping on an ordinary frame of a resize moves nothing. A part inside one that jumped
 * travels with it. Returns how many parts it moved.
 */
export function carryJumps(places: Map<HTMLElement, Placed>): number {
  const jumped: { readonly part: HTMLElement; readonly jump: PlaceJump }[] = [];
  const memo = new Map<HTMLElement, LaidOut>();
  for (const [part, before] of places) {
    if (!part.isConnected) continue;
    const now = placed(part, memo);
    places.set(part, now);
    const jump = placeJump(before, now);
    if (jump !== null) jumped.push({ part, jump });
  }
  if (!jumped.some(({ jump }) => jump.rearranged)) return 0;
  const timing = layerTiming();
  let moved = 0;
  // Only a part that visibly moves carries its contents; one that merely became narrower in place does not.
  const carried = jumped.filter(({ jump }) => jump.x !== 0 || jump.y !== 0 || jump.wider !== 0);
  for (const { part, jump } of carried) {
    if (carried.some((other) => other.part !== part && other.part.contains(part))) continue;
    const from: Keyframe = { transform: `translate(${String(-jump.x)}px, ${String(-jump.y)}px)` };
    const to: Keyframe = { transform: "none" };
    if (jump.wider > 0) {
      // Revealed from its old size, keeping its own rounded corners while it opens.
      const round = getComputedStyle(part).borderRadius;
      from["clipPath"] = `inset(0 ${String(jump.wider)}px ${String(jump.taller)}px 0 round ${round})`;
      to["clipPath"] = `inset(0 0 0 0 round ${round})`;
    }
    const animation = motion.play(part, [from, to], timing);
    if (animation !== null) {
      carries.set(part, { animation, laid: origin(part) });
      pace(animation, timing.duration);
    }
    moved += 1;
  }
  return moved;
}

/**
 * Keeps each carry on course when the layout under it settles after the change: a chart that keeps its old height
 * for one frame, for example, moves every section below it again a frame later. The part stays drawn where it is,
 * and the difference eases out over the rest of the carry, added to it so that a reveal goes on as it was.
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
    pace(follow, remaining);
  }
}
/**
 * Ends every carry and every follow added to one at once, each part at rest where it is laid out. A carry plays without
 * a fill and is never paused, so a finished one leaves nothing on the part: no transform, translate or clip.
 */
export function finishCarries(): void {
  for (const animation of [...paced.keys(), ...[...carries.values()].map((carry) => carry.animation)]) {
    if (animation.playState === "running" || animation.playState === "paused") animation.finish();
  }
  paced.clear();
  carries.clear();
}

/**
 * Carries the page's parts across a breakpoint when the window or device changes width, such as a window dragged past
 * a column count or a tablet turned, instead of letting them jump to their new rows and columns. Charts redraw at the
 * new width in the same frame (presentation/charts/sizing/use-chart-size.ts), so no layout hold is announced. Where every
 * part is laid out is recorded whenever the window, the page or one of its sections changes size, a page change
 * included. Reduced motion, a hidden
 * page and a glide already under way leave the change at once, and turning reduced motion on ends any carry under way.
 * Returns the way to stop watching.
 */
export function watchArrangement(): () => void {
  let width = document.documentElement.clientWidth;
  let places = new Map<HTMLElement, Placed>();
  // The page and its sections are watched as well as the window: the page may scroll inside the shell, so a section
  // growing, such as a chart taking its height, need not change the size of the document.
  const sections = new Set<Element>();
  // Only ever called from the observer, after layout: reading where everything is forces no extra style or layout
  // work, which would otherwise start transitions earlier than the page's own next frame.
  const record = (): void => {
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
    // A sidebar slide changes the room every frame; the page is recorded once when it has ended.
    // Reduced motion carries nothing, so it measures nothing either.
    if (isSliding() || prefersReducedMotion()) return;
    const now = document.documentElement.clientWidth;
    if (now !== width) {
      width = now;
      if (!prefersReducedMotion() && !document.hidden) carryJumps(places);
    } else {
      // A change of content: keep running carries on course as the layout settles under them.
      followCarries();
    }
    record();
  };
  const observer = new ResizeObserver(resized);
  observer.observe(document.documentElement);
  observer.observe(document.body);
  const stopFollowing = onSlideEnd(record);
  const stopListening = onReducedMotionChange((reduced) => {
    if (reduced) finishCarries();
  });
  return () => {
    stopListening();
    observer.disconnect();
    stopFollowing();
  };
}
