/** Which option of a segmented control a key goes to (shared/ui/range-selector.tsx). The contract is Bklit UI's. */
interface PressedKey {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

/**
 * The option a key goes to from the chosen one, or null for a key that is not the control's. The arrows go round, and
 * follow the page's direction. `chosen` is below 0 while nothing is: the keys then set out from the first option, which has
 * the focus. Browser shortcuts such as Alt+Left (back) are left alone.
 */
export function choiceForKey(pressed: PressedKey, chosen: number, options: number, rtl: boolean): number | null {
  if (options === 0 || pressed.altKey || pressed.ctrlKey || pressed.metaKey || pressed.shiftKey) return null;
  const from = Math.max(0, chosen);
  const onward = rtl ? -1 : 1;
  switch (pressed.key) {
    case "ArrowRight":
      return (from + onward + options) % options;
    case "ArrowLeft":
      return (from - onward + options) % options;
    case "Home":
      return 0;
    case "End":
      return options - 1;
    default:
      return null;
  }
}
