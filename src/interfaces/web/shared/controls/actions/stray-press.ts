/** A second press this soon after the first is the other half of a double click or a double tap. */
export const DOUBLE_PRESS_MS = 500;
/** How far apart, in px, the two halves of a double tap still land. */
const SAME_SPOT_PX = 24;
/** How closely, in px, the surroundings of a press are looked over. Every control is wider than this. */
const LOOK_PX = 8;

/** What a press belongs to: the control, or the panel, it lands in. */
const CONTROLS = "button, a[href], input, select, textarea, label, summary, [role='button'], [tabindex], dialog";
/** Everything a press goes on to do. A held pointer is left alone: scrolling starts from it. */
const PARTS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"] as const;

interface Press {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  /** The controls within reach of a second press, as they stood when this one landed. */
  readonly around: ReadonlySet<Element>;
}

const controlOf = (node: Element): Element => node.closest(CONTROLS) ?? node;

function controlsAround(node: Element, x: number, y: number): ReadonlySet<Element> {
  const found = new Set([controlOf(node)]);
  const reach = SAME_SPOT_PX + LOOK_PX;
  for (let dx = -reach; dx <= reach; dx += LOOK_PX)
    for (let dy = -reach; dy <= reach; dy += LOOK_PX) {
      const there = node.ownerDocument.elementFromPoint(x + dx, y + dy);
      if (there !== null) found.add(controlOf(there));
    }
  return found;
}

/**
 * Drops the second press of a double click or double tap when it lands on something that was not there for the first: a
 * panel or a question that just opened, or the page under one that just closed (UXC-15). A second press on the same
 * control, or on a neighbour that already stood there, goes through, and so does every press from a keyboard or
 * assistive technology. Returns the way to stop guarding.
 */
export function guardStrayPresses(root: Window = window): () => void {
  let last: Press | null = null;
  let stray = false;
  const judge = (event: MouseEvent): void => {
    const node = event.target;
    if (!(node instanceof Element)) return;
    if (event.type === "pointerdown") {
      // While a view transition draws the page, every press lands on the root, which has nothing to protect.
      stray =
        last !== null &&
        node !== node.ownerDocument.documentElement &&
        event.timeStamp - last.at < DOUBLE_PRESS_MS &&
        Math.hypot(event.clientX - last.x, event.clientY - last.y) <= SAME_SPOT_PX &&
        !last.around.has(controlOf(node));
      // A third press is still judged against the one that changed the screen.
      if (!stray) {
        const { clientX: x, clientY: y, timeStamp: at } = event;
        last = { x, y, at, around: controlsAround(node, x, y) };
      }
    }
    // A click from a key reports no click count, and is never stray.
    if (!stray || ((event.type === "click" || event.type === "dblclick") && event.detail === 0)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  /** A press that turned into a scroll, or a wheel between two presses, changed the screen on purpose. */
  const forget = (): void => {
    last = null;
    stray = false;
  };
  for (const type of PARTS) root.addEventListener(type, judge, true);
  root.addEventListener("pointercancel", forget, true);
  root.addEventListener("wheel", forget, { capture: true, passive: true });
  return () => {
    for (const type of PARTS) root.removeEventListener(type, judge, true);
    root.removeEventListener("pointercancel", forget, true);
    root.removeEventListener("wheel", forget, true);
  };
}
