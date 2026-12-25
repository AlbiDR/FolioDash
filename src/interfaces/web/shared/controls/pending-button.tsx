import type { ComponentChildren, ComponentProps, JSX } from "preact";
import { ChangeCue } from "../ui/change-cue";
import { Button } from "./actions/button";
import { WorkMark } from "./actions/work-mark";

/**
 * One button for an action that takes time. At rest it shows its label; while the action runs it shows its busy label
 * after a turning ring, cannot be pressed and states that it is busy. The words change at once, so the button's name is
 * never behind, and everything it can show keeps its room, so the button never changes width and nothing beside it moves.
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
  return (
    <Button {...attributes} disabled={busy || disabled === true} aria-busy={busy}>
      <span class="pending-label">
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
