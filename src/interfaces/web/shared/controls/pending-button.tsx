import type { ComponentChildren, ComponentProps, JSX } from "preact";
import { ChangeCue } from "../ui/change-cue";
import { Button } from "./actions/button";

/**
 * One button for an action that takes time. At rest it shows its label; while the action runs it shows its busy label,
 * cannot be pressed and states that it is busy. The words change at once, so the button's name is never behind, and the
 * other label keeps its room, so the button never changes width and nothing beside it moves.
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
  icon,
  disabled,
  ...attributes
}: Omit<ComponentProps<typeof Button>, "aria-busy" | "children" | "disabled"> & {
  /** This button's own action is running. Another action running is a reason for `disabled`. */
  readonly busy: boolean;
  readonly label: string;
  readonly busyLabel: string;
  /** Stands before both labels. */
  readonly icon?: ComponentChildren;
  /** Any other reason the button cannot be pressed now. */
  readonly disabled?: boolean;
}): JSX.Element {
  return (
    <Button {...attributes} disabled={busy || disabled === true} aria-busy={busy}>
      <span class="pending-label">
        <ChangeCue value={busy}>
          {icon}
          {busy ? busyLabel : label}
        </ChangeCue>
        <span class="pending-reserve" data-words={busy ? label : busyLabel} aria-hidden="true">
          {icon}
        </span>
      </span>
    </Button>
  );
}
