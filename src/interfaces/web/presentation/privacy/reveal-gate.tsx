import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { usePrivacy, useReveal } from "./privacy";
import { Button, type ButtonLevel } from "../../shared/controls/actions/button";

/** What the gated action takes, so it leaves the keyboard and screen readers while the way to show amounts stands in. */
export interface GatedAction {
  readonly "aria-hidden": boolean;
  readonly tabIndex: number;
}

/**
 * An action that needs amounts on screen, such as confirming a correction or choosing a version by its amounts. While
 * amounts are hidden, a button that shows them stands in its place, in the same space and the same look, so the action
 * is never greyed out without a reason. Pressing it shows the amounts and hands the focus to the action. Both are drawn
 * all the time and only one is visible, so the row never changes size and switching is immediate.
 *
 * @catalogue Amounts and privacy
 * @instead an action disabled while amounts are hidden, with no reason and no way to show them
 */
export function RevealGate(props: {
  /** The action itself, spreading what it is given. */
  readonly children: (gated: GatedAction) => JSX.Element;
  /** The words of the stand-in, such as "Show amounts to edit". */
  readonly label?: string;
  /** The level of the action it stands in for, so it looks the same. */
  readonly level?: ButtonLevel;
  /** Classes of its own. */
  readonly revealClass?: string;
  readonly class?: string;
  /** The stand-in cannot be pressed either, such as while a save runs. */
  readonly disabled?: boolean;
  /** Replaces the app's own reveal, for a screen that also moves focus somewhere of its own. */
  readonly onReveal?: () => void;
}): JSX.Element {
  const hidden = usePrivacy();
  const reveal = useReveal();
  const slot = useRef<HTMLSpanElement>(null);
  const focusAfterRender = useFocusAfterRender();
  return (
    <span ref={slot} class={["reveal-gate", props.class].filter(Boolean).join(" ")} data-private={hidden}>
      {props.children({ "aria-hidden": hidden, tabIndex: hidden ? -1 : 0 })}
      <Button
        level={props.level}
        class={["reveal-gate-show", props.revealClass].filter(Boolean).join(" ")}
        aria-hidden={!hidden}
        tabIndex={hidden ? 0 : -1}
        disabled={!hidden || props.disabled === true}
        onClick={() => {
          if (props.onReveal !== undefined) {
            props.onReveal();
            return;
          }
          reveal();
          focusAfterRender(() => slot.current?.firstElementChild as HTMLElement | null);
        }}
      >
        {props.label ?? "Show amounts"}
      </Button>
    </span>
  );
}
