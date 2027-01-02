// Layout journey: parts that a breakpoint moves to another row or column glide there when the window changes width.
import type { JourneyContext } from "./browser-steps.ts";

/** One Portfolio section: where it is laid out, where it is drawn now, and whether a carry is still playing on it. */
interface Part {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly drawnTop: number;
  readonly drawnLeft: number;
  readonly moving: boolean;
}

/** The page as one drawn frame showed it. */
interface Drawn {
  /** Milliseconds since the first frame drawn at the new width. */
  readonly after: number;
  readonly parts: readonly Part[];
  /** The page as a whole is being carried, as at the shell's own breakpoint. */
  readonly pageMoves: boolean;
}

interface AuditWindow extends Window {
  auditParts: () => Part[];
  auditFrames: Promise<Drawn[]>;
}

/** Puts the reader every step shares on the page. */
async function installReader(evaluateWith: JourneyContext["evaluateWith"]): Promise<void> {
  await evaluateWith(() => {
    (window as unknown as AuditWindow).auditParts = () =>
      [...document.querySelectorAll<HTMLElement>("#main-content > .dash > *")].map((part) => {
        let left = 0;
        let top = 0;
        for (let node: HTMLElement | null = part; node !== null; node = node.offsetParent as HTMLElement | null) {
          left += node.offsetLeft;
          top += node.offsetTop;
        }
        const box = part.getBoundingClientRect();
        return {
          top,
          left,
          width: part.offsetWidth,
          drawnTop: box.top + window.scrollY,
          drawnLeft: box.left + window.scrollX,
          moving: part
            .getAnimations()
            .some(
              (animation) =>
                animation.playState === "running" &&
                !(animation instanceof CSSAnimation) &&
                !(animation instanceof CSSTransition) &&
                (animation.effect as KeyframeEffect | null)
                  ?.getKeyframes()
                  .some((frame) => typeof frame["transform"] === "string" && frame["transform"] !== "none"),
            ),
        };
      });
  });
}

/** Reads every Portfolio section, after `frames` drawn frames. */
async function readParts(evaluateWith: JourneyContext["evaluateWith"], frames: number): Promise<readonly Part[]> {
  return (await evaluateWith(async (count) => {
    for (let index = 0; index < count; index += 1)
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    return (window as unknown as AuditWindow).auditParts();
  }, frames)) as readonly Part[];
}

/**
 * Records, from inside the page, the first two frames drawn at `width`, once `change` has asked for it. Asking for "the
 * next frame" from here reached a slow runner many frames late, when a carry could already be over, and so judged the
 * runner. Two frames, because a carry that starts and is then skipped looks right on the first and wrong on the second.
 */
async function firstFramesAt(
  evaluateWith: JourneyContext["evaluateWith"],
  width: number,
  change: () => Promise<void>,
): Promise<readonly Drawn[]> {
  await evaluateWith((target) => {
    const audit = window as unknown as AuditWindow;
    audit.auditFrames = new Promise((resolve) => {
      const drawn: Drawn[] = [];
      let began = 0;
      const deadline = performance.now() + 10_000;
      const read = (): Omit<Drawn, "after"> => ({
        parts: audit.auditParts(),
        pageMoves:
          document
            .querySelector("#main-content > .dash")
            ?.getAnimations()
            .some(
              (animation) =>
                animation.playState === "running" &&
                !(animation instanceof CSSAnimation) &&
                !(animation instanceof CSSTransition),
            ) === true,
      });
      const watch = (): void => {
        // The page is read inside the frame, with the animations' clock still at the time being drawn: read afterwards,
        // that clock has run on, and at a tenth of the speed a carry drawn where it was then read as finished. Layout
        // settles in passes, each reaching deeper elements (a chart takes its height after its card), so an observer
        // follows it down to the deepest element and the last reading is the frame as drawn.
        const path: Element[] = [];
        for (
          let node: Element | null = document.querySelector("#main-content > .dash svg text");
          node !== null;
          node = node.parentElement
        )
          path.unshift(node);
        if (path.length === 0) path.push(document.documentElement);
        let seen: Omit<Drawn, "after"> | null = null;
        const observer = new ResizeObserver(() => {
          observer.disconnect();
          if (window.innerWidth === target) seen = read();
          const next = path.shift();
          if (next !== undefined) observer.observe(next);
        });
        observer.observe(path.shift() as Element);
        const frame = new MessageChannel();
        // A message sent in a frame callback arrives once that frame has been drawn.
        frame.port1.onmessage = () => {
          observer.disconnect();
          if (seen !== null) {
            if (drawn.length === 0) began = performance.now();
            drawn.push({ after: performance.now() - began, ...seen });
          }
          if (drawn.length === 2 || performance.now() > deadline) resolve(drawn);
          else requestAnimationFrame(watch);
        };
        frame.port2.postMessage(0);
      };
      requestAnimationFrame(watch);
    });
  }, width);
  await change();
  return (await evaluateWith(() => (window as unknown as AuditWindow).auditFrames)) as readonly Drawn[];
}

/** How many columns the sections stand in: the distinct places their left edges start. */
const columns = (parts: readonly Part[]): number => new Set(parts.map((part) => Math.round(part.left / 8))).size;

/** Parts drawn where they are laid out, to the pixel: nothing is left mid-carry or offset. */
const atRest = (parts: readonly Part[]): boolean =>
  parts.length > 0 &&
  parts.every(
    (part) => !part.moving && Math.abs(part.drawnTop - part.top) <= 1 && Math.abs(part.drawnLeft - part.left) <= 1,
  );

/**
 * How far from its old place a carry may start: the first frame drawn shows a column 8px beside it, at the place it had a
 * moment earlier in the same resize. The jumps judged here are 200px and more.
 */
const START = 12;

/**
 * Parts carried from where they were: a frame after the change, each part that jumped far is still drawn on its way,
 * between its old place and its new one. Returns how many far jumps there were and how many of them were carried.
 */
function carriedFrom(
  before: readonly Part[],
  after: readonly Part[],
): { readonly far: number; readonly carried: number } {
  let far = 0;
  let carried = 0;
  after.forEach((part, index) => {
    const was = before[index];
    if (was === undefined) return;
    const distance = Math.hypot(part.top - was.top, part.left - was.left);
    if (distance < 200) return;
    far += 1;
    const remaining = Math.hypot(part.drawnTop - part.top, part.drawnLeft - part.left);
    const travelled = Math.hypot(part.drawnTop - was.top, part.drawnLeft - was.left);
    if (part.moving && remaining > 2 && remaining < distance + START && travelled < distance + START) carried += 1;
  });
  return { far, carried };
}

/** Reads the sections until they are at rest, for at most 1.5 seconds: about four times the carry's own length. */
async function restingParts(evaluateWith: JourneyContext["evaluateWith"]): Promise<readonly Part[]> {
  const deadline = Date.now() + 1500;
  let parts = await readParts(evaluateWith, 10);
  while (!atRest(parts) && Date.now() < deadline) parts = await readParts(evaluateWith, 5);
  return parts;
}

export async function layoutJourney({
  call,
  evaluate,
  evaluateWith,
  waitFor,
  check,
  visit,
}: JourneyContext): Promise<void> {
  const resize = async (width: number): Promise<void> => {
    await call("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
  };
  const motion = async (value: "reduce" | "no-preference"): Promise<void> => {
    await call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: "light" },
        { name: "prefers-reduced-motion", value },
      ],
    });
  };
  await visit("overview", 1440);
  await waitFor(
    async () => (await evaluate("!!document.querySelector('.portfolio-trend .chart-svg')")) === true,
    "Performance chart for the layout journey",
  );
  await installReader(evaluateWith);
  const carryLength = Number(
    await evaluate("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--time-layer'))"),
  );
  // Reduced motion first, which changes the page at once: find where the sections stop standing side by side while the
  // sidebar is still a column, and check that the change there is immediate.
  await motion("reduce");
  let wide = 0;
  let narrow = 0;
  let previous = await readParts(evaluateWith, 2);
  for (let width = 1600; width >= 1040 && narrow === 0; width -= 20) {
    await resize(width);
    const parts = await readParts(evaluateWith, 1);
    if (columns(parts) < columns(previous) && atRest(parts)) {
      wide = width + 20;
      narrow = width;
    }
    previous = parts;
  }
  await check(
    String(narrow > 0),
    "breakpoint, reduced motion: the Portfolio's sections change from side by side to stacked at once",
  );
  await resize(wide);
  // The cards below the window wait at an older width until the window has kept its own (shared/ui/window/hold-unseen.ts).
  await waitFor(
    async () => (await evaluate("document.querySelector('[data-waiting]') === null")) === true,
    "the cards below the window have the width of the page",
  );
  await readParts(evaluateWith, 2);

  // Full motion, narrowing then widening: the far jumps start from the old place and every section ends at its own.
  await motion("no-preference");
  for (const [from, to, direction] of [
    [wide, narrow, "narrowing"],
    [narrow, wide, "widening"],
  ] as const) {
    const before = await readParts(evaluateWith, 2);
    const drawn = await firstFramesAt(evaluateWith, to, () => resize(to));
    // A carry arrives by twice its length however slow the frames are (shared/motion/layout-glide.ts), so a frame later
    // than that shows it at rest.
    const judged = drawn.filter((frame, index) => index === 0 || frame.after < 1.5 * carryLength);
    const jumps = judged.map((frame) => carriedFrom(before, frame.parts));
    await check(
      String(jumps.length > 0 && jumps.every(({ far, carried }) => far >= 1 && carried === far)),
      `breakpoint ${direction} (${String(from)} to ${String(to)}): sections that change row or column glide from where they were (${jumps.map(({ far, carried }, index) => `${String(carried)} of ${String(far)} at ${String(Math.round(judged[index]?.after ?? 0))}ms`).join(", ")})`,
    );
    const settled = await restingParts(evaluateWith);
    await check(String(atRest(settled)), `breakpoint ${direction}: every section comes to rest where it is laid out`);
    await check(
      `(() => { const svg = document.querySelector('.portfolio-trend .chart-svg'); if (!svg) return false; const box = svg.getBoundingClientRect(); return Math.abs(svg.viewBox.baseVal.width - Math.round(box.width)) <= 1 && svg.getAttribute('preserveAspectRatio') !== 'none'; })()`,
      `breakpoint ${direction}: Performance is drawn at its final width once the sections arrive`,
    );
  }

  // An ordinary step of a window drag, with no breakpoint: text rewraps, and nothing is carried.
  await resize(wide + 20);
  const step = await readParts(evaluateWith, 1);
  await check(
    String(step.length > 0 && step.every((part) => !part.moving)),
    "window drag without a breakpoint: no section is carried",
  );

  // The shell's own breakpoint: below 64rem the sidebar becomes a drawer, and the page glides into the room it leaves.
  await resize(1100);
  await readParts(evaluateWith, 40);
  const shell = await firstFramesAt(evaluateWith, 1000, () => resize(1000));
  await check(
    String(shell[0]?.pageMoves === true),
    "shell breakpoint: the page glides into the room the sidebar leaves",
  );
  await check(
    String(atRest(await restingParts(evaluateWith))),
    "shell breakpoint: every section comes to rest where it is laid out",
  );
  await resize(1440);
  await readParts(evaluateWith, 40);
}
