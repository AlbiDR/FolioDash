import type { TargetedEvent } from "preact";
import { useRef, useState } from "preact/hooks";
import { withoutThousandsMarks } from "../../../../core/values/signs";
import { useMaskedAmountInput, usePrivacy } from "../privacy/privacy";

type BoxEvent = TargetedEvent<HTMLInputElement>;

/** A figure as a person would type it: without the thousands marks and the empty decimals the app added (`3˙000,00` is `3000`). */
const asTyped = (shown: string): string => withoutThousandsMarks(shown).replace(/,0+$/u, "");

/**
 * The attributes of a text box a figure is typed into. Once the person leaves it, it shows the figure as it was read
 * (`3000` becomes `3˙000,00`), so a slip is seen at once. When they come back it is plain again, so correcting it never
 * means deleting marks they did not type. Coming back alone changes no answer. While amounts are hidden it is masked.
 *
 * @catalogue Fields and choices
 * @instead rewriting a typed figure by hand when its box is left
 */
export function useFigureInput(props: {
  readonly value: string;
  /** The figure as the app shows it, or null when it cannot be read: then it stays as it was typed. */
  readonly read: (typed: string) => string | null;
  readonly onInput: (value: string) => void;
  /** Replaces the privacy provider's way of showing the amounts again. */
  readonly onReveal?: (() => void) | undefined;
}): ReturnType<ReturnType<typeof useMaskedAmountInput>> & {
  readonly onInput: (event: BoxEvent) => void;
  readonly onFocus: (event: BoxEvent) => void;
  readonly onBlur: (event: BoxEvent) => void;
} {
  const { value, read } = props;
  const hidden = usePrivacy();
  // The person is in the box and has typed nothing yet.
  const [opened, setOpened] = useState(false);
  const edited = useRef(false);
  const masked = useMaskedAmountInput(props.onReveal)(opened && read(value) !== null ? asTyped(value) : value);

  return {
    ...masked,
    onFocus: (event) => {
      const box = event.currentTarget;
      // Before the next key and the next drawing, but after this event: Chrome selects the text only once it is over.
      queueMicrotask(() => {
        if (hidden || read(value) === null || box.value !== value || document.activeElement !== box) return;
        // New text loses the selection, such as the whole figure that Tab selects.
        const before = (at: number | null): number => withoutThousandsMarks(value.slice(0, at ?? undefined)).length;
        const [start, end] = [before(box.selectionStart), before(box.selectionEnd)];
        box.value = asTyped(value);
        box.setSelectionRange(start, end);
      });
      edited.current = false;
      setOpened(true);
    },
    onInput: (event) => {
      edited.current = true;
      setOpened(false);
      props.onInput(event.currentTarget.value);
    },
    onBlur: (event) => {
      // From the box itself once it was typed in: what was typed last may not have been drawn yet.
      const typed = edited.current ? event.currentTarget.value : value;
      edited.current = false;
      setOpened(false);
      const shown = hidden ? null : read(typed);
      if (shown !== null && shown !== typed) props.onInput(shown);
    },
  };
}
