/** How long the pointer rests at the edge before the sidebar comes, so passing by opens nothing. */
const REST_MS = 120;
/** Farther from the edge than this, in pixels, the pointer has left it. */
const EDGE = 20;
/** How far beside the sidebar the pointer still counts as by it. */
const NEAR = 32;

/** Where the pointer is, and how long the sidebar waits for it there before it goes; null: for as long as it likes. */
const WAIT = {
  on: null,
  /** A slip over its edge costs nothing. */
  near: 700,
  /** Off to the page: the sidebar is out of the way at once. */
  away: 160,
  /** Out of the window, often by going past the edge it came from. */
  outside: 1000,
} as const;
type Zone = keyof typeof WAIT;

/**
 * When the hidden sidebar comes out and when it goes. It comes when a mouse rests at the edge or presses it, also when the
 * mouse shot past the window's edge, and never while a button is held, as in selecting text. It goes sooner the farther
 * the mouse has left it, at once on Escape and on a press beside it, and turns back when the mouse catches it on its way
 * out. It stays while the keyboard is in it. A finger has no such edge, where a swipe goes back, and the keyboard has the
 * toggle in the top bar, which gets the focus back from Escape.
 */
export function watchSheet(sheet: HTMLElement, strip: HTMLElement, show: (out: boolean) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let out = false;
  let leaving = false;
  let zone: Zone = "on";
  /** Sent away, it waits until the pointer has left the edge. */
  let sentAway = false;
  const turn = (next: boolean, after: number): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const focused = sheet.contains(document.activeElement) ? document.activeElement : null;
      if (!next && !sentAway && focused?.matches(":focus-visible") === true) return;
      leaving = out && !next;
      out = next;
      zone = "on";
      show(next);
    }, after);
  };
  const enter = (next: Zone): void => {
    if (next === zone) return;
    zone = next;
    const wait = WAIT[next];
    if (wait === null) clearTimeout(timer);
    else turn(false, wait);
  };
  const sendAway = (): void => {
    sentAway = true;
    turn(false, 0);
  };
  const listening = new AbortController();
  const on = (
    target: HTMLElement | Window,
    type: string,
    act: (event: PointerEvent & KeyboardEvent & FocusEvent) => void,
  ): void => {
    target.addEventListener(type, act as (event: Event) => void, { signal: listening.signal, capture: true });
  };

  on(strip, "pointerenter", ({ pointerType, buttons }) => {
    if (pointerType === "mouse" && buttons === 0 && !sentAway && !out) turn(true, REST_MS);
  });
  on(strip, "pointerleave", ({ clientX }) => {
    if (!out && clientX > 0) clearTimeout(timer);
  });
  on(window, "pointermove", ({ pointerType, clientX, buttons }) => {
    if (pointerType !== "mouse") return;
    if (clientX > EDGE) sentAway = false;
    if (out) {
      const end = sheet.offsetLeft + sheet.offsetWidth;
      enter(clientX <= end ? "on" : clientX <= end + NEAR ? "near" : "away");
    } else if (leaving && !sentAway && buttons === 0) {
      const { right } = sheet.getBoundingClientRect();
      leaving = right > 0;
      if (leaving && clientX < right) turn(true, 0);
    }
  });
  on(document.documentElement, "pointerleave", ({ target, pointerType }) => {
    if (out && target === document.documentElement && pointerType === "mouse") enter("outside");
  });
  on(window, "pointerdown", ({ target }) => {
    if (target === strip) turn(true, 0);
    else if (!(target instanceof Node && sheet.contains(target))) sendAway();
  });
  on(window, "keydown", ({ key }) => {
    if (key !== "Escape") return;
    if (out && sheet.contains(document.activeElement))
      document.querySelector<HTMLElement>(`[aria-controls="${sheet.id}"]`)?.focus();
    sendAway();
  });
  on(sheet, "focusout", ({ relatedTarget }) => {
    const wait = WAIT[zone];
    if (out && wait !== null && !(relatedTarget instanceof Node && sheet.contains(relatedTarget))) turn(false, wait);
  });
  return () => {
    clearTimeout(timer);
    listening.abort();
  };
}
