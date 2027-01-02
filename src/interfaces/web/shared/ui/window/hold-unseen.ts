/** What can wait: a card of a page or of a group of cards, and a block of a long list (shared/controls/rows/list-row.css). */
const PARTS = "#main-content .dash > *, #main-content .drawn-in-sight";
/** How far below the window a part must start to wait, and how near it may come before it stops waiting, in pixels. */
const NEAR = 200;
/** How long after the last change of the window's width it counts as over, in milliseconds. */
const OVER_MS = 140;
/** Over how many frames everything that waited comes back, so that no frame has all of it to lay out. */
const BACK_FRAMES = 12;

/** What a part that waits is given: its size, no room across, and a layout that nothing else can reach. */
const waiting = (box: DOMRect): Readonly<Record<string, string>> => ({
  width: `${String(box.width)}px`,
  height: `${String(box.height)}px`,
  "margin-inline-end": `${String(-box.width)}px`,
  "justify-self": "start",
  contain: "strict",
});

/** A part that waits: what its own style said before, and what stands beside it. */
interface Held {
  readonly before: Readonly<Record<string, string>>;
  readonly row: readonly HTMLElement[];
}

/** The parts that start well below the window, from the top down. A group of cards is not one: its cards are. */
function farBelow(): readonly { readonly part: HTMLElement; readonly box: DOMRect }[] {
  const line = window.innerHeight + NEAR;
  const found: { part: HTMLElement; box: DOMRect }[] = [];
  for (const part of document.querySelectorAll<HTMLElement>(PARTS)) {
    // One that still waits, from a change just before this one, goes on waiting: held again, it would take the size it
    // was given for its own, and keep it.
    if (part.matches(".dash") || part.closest("[data-waiting]") !== null) continue;
    const last = found.at(-1);
    if (last?.part.contains(part) === true) continue;
    const box = part.getBoundingClientRect();
    if (box.top > line && box.height > 0) found.push({ part, box });
  }
  // What has the keyboard keeps it, so it is not taken out of the drawing, nor is what stands beside it.
  const inUse = found.find(({ part }) => part.contains(document.activeElement))?.box.top;
  return inUse === undefined ? found : found.filter(({ box }) => Math.abs(box.top - inUse) >= 1);
}

/**
 * While the window changes width, what stands well below it waits: it keeps the size it has, and what is in it is not
 * drawn (`data-waiting`, app/styles/shell.css). Nobody sees it, and it took most of every frame: Safari's engine decides the
 * style of every element again at each width where the page changes its frame, and of everything in a list at many others.
 * Each part is back as soon as it comes near the window, and the others once the change is over, a few a frame, the nearest
 * first. A part that waits takes no room across, so a narrower page is not held open by it. Returns the way to stop.
 */
export function holdUnseen(): () => void {
  const held = new Map<HTMLElement, Held>();
  let width = window.innerWidth;
  let over = 0;
  let frame = 0;
  /** Brings a part back with all that stands beside it: a chart takes its height from the cards of its row. */
  const release = (first: HTMLElement): void => {
    const row = held.get(first)?.row ?? [];
    for (const part of row) {
      for (const [name, value] of Object.entries(held.get(part)?.before ?? {})) part.style.setProperty(name, value);
      held.delete(part);
      near.unobserve(part);
      part.removeAttribute("data-waiting");
    }
    // What is drawn again starts its arrival again: bars grow and rows rise as on a page just opened. It had arrived.
    for (const part of row)
      for (const animation of part.getAnimations({ subtree: true }))
        if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
  };
  const near = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) release(entry.target as HTMLElement);
    },
    { rootMargin: `0px 0px ${String(NEAR)}px 0px` },
  );
  const releaseSome = (count: number): void => {
    for (const part of [...held.keys()].slice(0, count)) release(part);
    if (held.size > 0)
      frame = requestAnimationFrame(() => {
        releaseSome(count);
      });
  };
  const resized = (): void => {
    // The bars of a phone's browser change the height alone as the page scrolls.
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    cancelAnimationFrame(frame);
    clearTimeout(over);
    const began = over === 0;
    over = window.setTimeout(() => {
      over = 0;
      releaseSome(Math.ceil(held.size / BACK_FRAMES));
    }, OVER_MS);
    if (!began) return;
    const far = farBelow().map(({ part, box }) => ({ part, top: box.top, given: waiting(box) }));
    for (const { part, top, given } of far) {
      held.set(part, {
        before: Object.fromEntries(Object.keys(given).map((name) => [name, part.style.getPropertyValue(name)])),
        row: far.filter((other) => Math.abs(other.top - top) < 1).map((other) => other.part),
      });
      for (const [name, value] of Object.entries(given)) part.style.setProperty(name, value);
      part.setAttribute("data-waiting", "");
      near.observe(part);
    }
  };
  window.addEventListener("resize", resized);
  return () => {
    window.removeEventListener("resize", resized);
    cancelAnimationFrame(frame);
    clearTimeout(over);
    for (const part of [...held.keys()]) release(part);
    near.disconnect();
  };
}
