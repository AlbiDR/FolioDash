/*
 * Presses while the new theme spreads (theme-morph.ts). The page under the old theme's picture is live, so every press is
 * the browser's own, on the control it was made on: nothing here finds out what a press was meant for, and nothing sends
 * one again. A press sent by a script goes round what the browser protects: a press taken back by sliding off, a control
 * that is off, and the windows only a person's own press may open (sign-in, a file chooser).
 *
 * Only in the first frames, while the browser takes its picture of the old theme, does a pointer meet the root element and
 * no control. Such a press is lost and the person presses again. The one exception is the button that started the reveal,
 * which is listening already: a press that begins and ends on it turns the light round.
 */

/** A reveal under way, as far as a press needs to know it. */
export interface PressedReveal {
  /** The button whose second press turns the light round; none where every press ends it. */
  readonly button: HTMLElement | undefined;
  /** False from the moment the reveal ends, though its picture may need a moment more to go. */
  readonly running: () => boolean;
  readonly turn: () => void;
  readonly end: () => void;
  /** Settles once the picture has gone. */
  readonly over: Promise<unknown>;
}

/** True where a press lies on the button: its box and the hit box laid over it (docs/operations/web-quality.md). */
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

/**
 * Listens for as long as the reveal runs. A press on the button that started it turns the light round and starts no second
 * change. Any other press, from a pointer, a finger or the keyboard, ends the reveal and goes on its own way.
 */
export function hearPresses({ button, running, turn, end, over }: PressedReveal): void {
  const ears = new AbortController();
  const options = { capture: true, signal: ears.signal };
  /** The last press began on the button, though the browser gave it to the root. */
  let begun = false;
  const onPicture = (event: MouseEvent): boolean =>
    button !== undefined && event.target === document.documentElement && covers(button, event);
  const onButton = (event: Event): boolean => button?.contains(event.target as Node) ?? false;
  const down = (event: PointerEvent): void => {
    begun = onPicture(event);
    if (!begun && !onButton(event)) end();
  };
  const click = (event: MouseEvent): void => {
    if (!onButton(event) && !(begun && onPicture(event))) end();
    else if (running()) {
      event.preventDefault();
      event.stopPropagation();
      turn();
    }
  };
  window.addEventListener("pointerdown", down, options);
  window.addEventListener("click", click, options);
  void over.then(() => {
    ears.abort();
  });
}
