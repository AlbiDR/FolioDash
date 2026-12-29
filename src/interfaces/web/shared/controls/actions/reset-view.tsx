import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../motion/animate";
import { Icon } from "../../ui/icons";
import { IconButton } from "./icon-button";

/** The reset: the arrow whips round twice the way it points, on top of the lean it already has, and settles. */
const SPIN: Keyframe[] = [{ rotate: "0deg" }, { rotate: "-720deg" }];

/** The squircle answers the reset: it squashes under the press, swells, then shrinks away as the view comes back. */
const DEPART: Keyframe[] = [
  { scale: "1", opacity: 1, offset: 0 },
  { scale: "0.84", opacity: 1, offset: 0.16 },
  { scale: "1.2", opacity: 1, offset: 0.45 },
  { scale: "0.2", opacity: 0, offset: 1 },
];

/** How long the ripple that leaves the squircle on a reset is kept, after which its attribute is removed. */
const RIPPLE_KEPT_MS = 1200;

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
 * It moves the way its arrow promises, and fully (owner direction, 2026-12-19: motion is embraced or not used). Arriving
 * (state-icons.css), the squircle pops up from small and overshoots, the arrow winds three quarters of a turn into
 * place as its arc draws itself in, and the arrowhead lands last with a kick. It answers a pointer and a press as every
 * raised button does, while the arrow leans back, ready, and is pulled further back by a press. A reset whips the arrow round twice, the
 * squircle swells and sends a ripple out, then shrinks away as the view returns. Its surface is the toolbar's raised
 * squircle. Under reduced motion it simply appears and goes.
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
  const ripple = useRef(0);
  return (
    <IconButton
      class={props.class === undefined ? "reset-view" : `reset-view ${props.class}`}
      label={props.label}
      title={props.active ? props.label : undefined}
      disabled={!props.active}
      aria-hidden={props.active ? undefined : "true"}
      data-active={props.active ? "true" : "false"}
      onClick={(event) => {
        const button = event.currentTarget;
        const style = getComputedStyle(button);
        const icon = button.querySelector("svg");
        const timing = timingFrom(style, "--duration-arrival", "--ease-smooth");
        if (icon !== null) motion.play(icon, SPIN, { ...timing, composite: "add" });
        // Each leg of the squircle's answer eases on its own, so the squash, the swell and the leaving each settle.
        const legs = DEPART.map((frame) => ({ ...frame, easing: timing.easing }));
        if (motion.play(button, legs, { ...timing, easing: "linear" }) !== null) {
          // A reset soon after another sends its own ripple: the last one is taken off first, and the browser told so.
          window.clearTimeout(ripple.current);
          delete button.dataset.resetting;
          button.getAnimations({ subtree: true });
          button.dataset.resetting = "";
          ripple.current = window.setTimeout(() => {
            delete button.dataset.resetting;
          }, RIPPLE_KEPT_MS);
        }
        props.onReset();
      }}
    >
      <Icon name="reset" size={20} />
    </IconButton>
  );
}
