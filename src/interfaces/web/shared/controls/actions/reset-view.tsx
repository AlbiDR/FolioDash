import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../motion/animate";
import { Icon } from "../../ui/icons";

/** The press that resets: the arrow turns once all the way back, on top of the lean it already has under the pointer. */
const SPIN: Keyframe[] = [{ rotate: "0deg" }, { rotate: "-360deg" }];

/**
 * A small squircle icon that puts a view back to its default: a chart's pinned date or highlighted line, a list's chosen
 * filter. It shows only while the view is not at its default, so its appearance is itself the sign that what is on
 * screen is a chosen view; at rest it takes no space of its own in the reading order and cannot be focused.
 *
 * Library search, 2026-12-19 (component-sources.md): Astryx `IconButton` (`@astryxdesign/core` 0.7.29, MIT), contract
 * and guidance read: an icon-only button with a specific accessible label and a tooltip, the icon at 3:1 contrast in
 * every state. Taken: the specific label (the caller names what is reset) and the tooltip (the native title). Departure:
 * Astryx keeps a disabled icon button focusable with `aria-disabled`; this one leaves while there is nothing to reset,
 * because a reset that is always on screen says nothing about the view, and the owner asked for it to appear only when
 * it applies. Its slot is kept, so nothing moves when it arrives. No code ported.
 *
 * It is alive in the way its arrow suggests (state-icons.css): arriving, the arc draws itself in as the icon winds into
 * place and the arrowhead lands last; under a pointer the arrow leans back, further under a press; and a reset turns it
 * once all the way round while it leaves. Its surface is the toolbar's raised squircle. Under reduced motion it simply
 * appears and goes.
 *
 * @catalogue Actions
 * @instead a "Reset" text button, or a reset control that is always shown and greyed out
 */
export function ResetView(props: {
  /** Whether the view is off its default, so a reset would change something. */
  readonly active: boolean;
  /** What is reset, read by screen readers and shown as the tooltip, for example "Reset chart inspection". */
  readonly label: string;
  readonly onReset: () => void;
  readonly class?: string;
}): JSX.Element {
  const [motion] = useState(() => createMotion());
  return (
    <button
      type="button"
      class={props.class === undefined ? "icon-button reset-view" : `icon-button reset-view ${props.class}`}
      aria-label={props.label}
      title={props.active ? props.label : undefined}
      disabled={!props.active}
      aria-hidden={props.active ? undefined : "true"}
      data-active={props.active ? "true" : "false"}
      onClick={(event) => {
        const icon = event.currentTarget.querySelector("svg");
        if (icon !== null)
          motion.play(icon, SPIN, {
            ...timingFrom(getComputedStyle(event.currentTarget), "--duration-medium", "--ease-smooth"),
            composite: "add",
          });
        props.onReset();
      }}
    >
      <Icon name="reset" size={18} />
    </button>
  );
}
