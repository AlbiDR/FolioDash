/*
 * Presses while the new theme spreads (theme-morph.ts). The page is then one picture, and Chromium and WebKit both hand
 * every pointer press to the root element. So the press is read here, by where it lands: on the button that started the
 * reveal it turns the light round, and anywhere else it ends the reveal at once and goes on to what it was meant for.
 */

/** A reveal under way, as far as a press needs to know it. */
export interface PressedReveal {
  readonly button: HTMLElement;
  /** False from the moment the reveal ends, though its picture may need a moment more to go. */
  readonly running: () => boolean;
  readonly turn: () => void;
  readonly end: () => void;
  /** Settles once the page itself is back under the pointer. */
  readonly over: Promise<unknown>;
}

/** True where a press belongs to the button: its box and the hit box laid over it (docs/operations/web-quality.md). */
function covers(button: HTMLElement, press: MouseEvent): boolean {
  const box = button.getBoundingClientRect();
  const hit = getComputedStyle(button, "::after");
  const reach = (side: "top" | "right" | "bottom" | "left"): number => Math.min(0, parseFloat(hit[side]) || 0);
  return (
    press.clientX >= box.left + reach("left") &&
    press.clientX <= box.right - reach("right") &&
    press.clientY >= box.top + reach("top") &&
    press.clientY <= box.bottom - reach("bottom")
  );
}

/** Gives a press that landed on the picture to what lies there on the page. */
function passOn(press: MouseEvent): void {
  const meant = document.elementFromPoint(press.clientX, press.clientY);
  if (meant === null) return;
  const field = meant.closest<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
  field?.focus();
  meant.dispatchEvent(new MouseEvent("click", press));
  if (field?.matches("select, [type='date']") !== true || !("showPicker" in field)) return;
  try {
    field.showPicker();
  } catch {
    // The browser wants a press of its own for this list; the field has the focus and the next press opens it.
  }
}

/** Listens for as long as the reveal runs, and until a press that ended it has arrived. */
export function hearPresses(reveal: PressedReveal): void {
  const { button, running, turn, end, over } = reveal;
  const ears = new AbortController();
  const options = { capture: true, signal: ears.signal };
  const picture = document.documentElement;
  /** A pointer went down on the picture and its click has not come yet. */
  let pressed = false;
  const release = (): void => {
    pressed = false;
    if (!running()) ears.abort();
  };
  const down = (event: PointerEvent): void => {
    pressed = running() && event.target === picture;
    if (!running()) ears.abort();
    else if (pressed ? !covers(button, event) : !button.contains(event.target as Node)) end();
  };
  const click = (event: MouseEvent): void => {
    if (event.target !== picture) {
      // From the keyboard, or a tap the browser aimed again after the picture had gone.
      if (running() && button.contains(event.target as Node)) {
        event.preventDefault();
        event.stopPropagation();
        turn();
      } else end();
    } else if (running() && covers(button, event)) turn();
    else if (pressed) {
      end();
      void over.then(() => {
        passOn(event);
      });
    }
    release();
  };
  window.addEventListener("pointerdown", down, options);
  window.addEventListener("click", click, options);
  window.addEventListener("pointercancel", release, options);
  void over.then(() => {
    if (!pressed) ears.abort();
  });
}
