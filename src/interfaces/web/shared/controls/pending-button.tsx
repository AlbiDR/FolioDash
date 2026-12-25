import type { ComponentChildren, ComponentProps, JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { ChangeCue } from "../ui/change-cue";
import { Button } from "./actions/button";
import { WorkMark } from "./actions/work-mark";

/**
 * The browser takes the focus from a button that cannot be pressed, so a person at the keyboard stood nowhere once the
 * action had run. Gives it back when the action ends, unless the person or the screen has moved it elsewhere meanwhile.
 */
function useKeptFocus(busy: boolean): RefObject<HTMLSpanElement | null> {
  const inside = useRef<HTMLSpanElement>(null);
  const held = useRef<{ readonly visible: boolean } | null>(null);
  useLayoutEffect(() => {
    const button = inside.current?.closest("button") ?? null;
    if (button === null) return;
    if (busy) {
      held.current = document.activeElement === button ? { visible: button.matches(":focus-visible") } : null;
      return;
    }
    const before = held.current;
    held.current = null;
    if (before === null || button.disabled || document.activeElement !== document.body) return;
    // A pointer's press showed no ring, so its focus comes back without one.
    const how: FocusOptions & { readonly focusVisible: boolean } = {
      preventScroll: true,
      focusVisible: before.visible,
    };
    button.focus(how);
  }, [busy]);
  return inside;
}

/**
 * One button for an action that takes time. At rest it shows its label; while the action runs it shows its busy label
 * after a turning ring, cannot be pressed and states that it is busy; the focus it held comes back to it at the end. The
 * words change at once, so the button's name is never behind, and everything it can show keeps its room, so the button never changes width and nothing beside it moves.
 *
 * The end of the action says nothing about its outcome, so the ring only becomes a tick where the caller says `saved`.
 *
 * It is not the guard against a second run: the caller is, because the button only knows what it was last told.
 *
 * @catalogue Actions
 * @instead a button that keeps its own busy flag
 */
export function PendingButton({
  busy,
  label,
  busyLabel,
  saved,
  icon,
  disabled,
  ...attributes
}: Omit<ComponentProps<typeof Button>, "aria-busy" | "children" | "disabled"> & {
  /** This button's own action is running. Another action running is a reason for `disabled`. */
  readonly busy: boolean;
  readonly label: string;
  readonly busyLabel: string;
  /** The action is confirmed to have saved what it was for, and nothing has changed since. Never for a guess. */
  readonly saved?: boolean;
  /** Stands before the label at rest. */
  readonly icon?: ComponentChildren;
  /** Any other reason the button cannot be pressed now. */
  readonly disabled?: boolean;
}): JSX.Element {
  const mark = <span class="work-mark work-mark-room" />;
  const inside = useKeptFocus(busy);
  return (
    <Button {...attributes} disabled={busy || disabled === true} aria-busy={busy}>
      <span class="pending-label" ref={inside}>
        <ChangeCue value={busy}>
          {busy || saved === true ? <WorkMark done={!busy} /> : icon}
          {busy ? busyLabel : label}
        </ChangeCue>
        <span class="pending-reserve" data-words={label} aria-hidden="true">
          {saved === undefined ? icon : mark}
        </span>
        <span class="pending-reserve" data-words={busyLabel} aria-hidden="true">
          {mark}
        </span>
      </span>
    </Button>
  );
}
