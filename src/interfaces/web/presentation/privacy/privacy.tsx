import type { DeviceStorage } from "../../shared/ui/storage/device-storage";
import { type ComponentChildren, type JSX, createContext } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { type EuroCents, toEuroCents, ZERO_CENTS } from "../../../../core/values/money";
import { AnimatedFigure } from "../animated-figure";
import { Icon } from "../../shared/ui/icons";
import { MASK, amountText, readPrivacyChoice, writePrivacyChoice } from "./privacy-choice";
import { NO_AMOUNT } from "../missing-value";
import { Button } from "../../shared/controls/actions/button";

const PrivacyContext = createContext(true);
const RevealContext = createContext<() => void>(() => undefined);

/**
 * Whether amounts are hidden now: true while they are. Every figure and field reads the choice here.
 *
 * @catalogue Amounts and privacy
 * @instead reading the privacy choice from storage
 */
export function usePrivacy(): boolean {
  return useContext(PrivacyContext);
}

/** Turns the hiding off, as the person asked: the app's own way to show amounts again. */
export function useReveal(): () => void {
  return useContext(RevealContext);
}

export function PrivacyProvider(props: {
  readonly hidden: boolean;
  /** Turns the hiding off, for a hidden amount field the person presses to type into. */
  readonly onReveal?: () => void;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <PrivacyContext.Provider value={props.hidden}>
      <RevealContext.Provider value={props.onReveal ?? noReveal}>{props.children}</RevealContext.Provider>
    </PrivacyContext.Provider>
  );
}

function noReveal(): void {
  // Without a provider callback a hidden field stays hidden.
}

/**
 * The attributes of a text field the person types an amount into. While amounts are hidden the field shows the mask,
 * cannot be typed into, and pressing it shows the amounts again, so a typed figure is never on screen under the
 * privacy choice. `reveal` replaces the provider's, for a screen that already has its own.
 */
export function useMaskedAmountInput(reveal?: () => void): (value: string) => {
  readonly value: string;
  readonly readOnly: boolean;
  readonly "aria-readonly": boolean;
  readonly onClick: () => void;
} {
  const hidden = usePrivacy();
  const reveals = useContext(RevealContext);
  return (value) => ({
    value: hidden ? MASK : value,
    readOnly: hidden,
    "aria-readonly": hidden,
    onClick: () => {
      if (hidden) (reveal ?? reveals)();
    },
  });
}

/**
 * An amount that follows the privacy choice. Shown and hidden occupy the same
 * fixed width (set in CSS, never taken from the figure), so switching does not
 * move anything, and the width does not reveal how large the number is. A hidden
 * amount is announced as hidden, not read out.
 *
 * @catalogue Amounts and privacy
 * @instead printing a formatted amount directly
 */
export function Amount(props: {
  readonly cents: EuroCents | null;
  readonly signed?: boolean;
  readonly empty?: string;
}): JSX.Element {
  const hidden = usePrivacy();
  const kind = props.signed === true ? "amount signed" : "amount";
  const signed = props.signed === true;
  const masked = hidden && props.cents !== null;
  return (
    <AnimatedFigure
      class={`${kind}${props.cents === null ? " empty" : masked ? " masked" : ""}`}
      value={hidden ? null : props.cents}
      text={props.cents === null ? (props.empty ?? "-") : amountText(props.cents, hidden, signed)}
      format={signed ? formatSignedFrame : formatFrame}
      masked={masked}
      // A word given for an empty amount ("Blank") is read as it is; the dash is named instead.
      {...(props.cents === null && props.empty === undefined ? { missing: NO_AMOUNT } : {})}
    />
  );
}

function formatFrame(value: number): string {
  return amountText(toEuroCents(Math.round(value)) ?? ZERO_CENTS, false);
}

function formatSignedFrame(value: number): string {
  return amountText(toEuroCents(Math.round(value)) ?? ZERO_CENTS, false, true);
}

/**
 * The one button that shows or hides every amount on every screen.
 *
 * @catalogue Amounts and privacy
 * @instead a second button that shows or hides amounts
 */
export function PrivacyToggle(props: {
  readonly hidden: boolean;
  readonly onChange: (hidden: boolean) => void;
}): JSX.Element {
  // The pointer that toggled the eye is still over it, so its hover motion waits until the pointer leaves and returns;
  // otherwise a blink or a peek would play over the eye opening or being struck through.
  const [settling, setSettling] = useState(false);
  return (
    <Button
      class="privacy-toggle"
      aria-pressed={props.hidden}
      data-settling={settling ? "true" : undefined}
      onClick={() => {
        setSettling(true);
        props.onChange(!props.hidden);
      }}
      onPointerLeave={() => {
        setSettling(false);
      }}
    >
      <span key={props.hidden ? "hidden" : "shown"} class="privacy-icon">
        <Icon name={props.hidden ? "eye-off" : "eye"} size={18} />
      </span>
      <span class="toggle-label">{props.hidden ? "Amounts hidden" : "Amounts shown"}</span>
      <span class="visually-hidden">. Press to {props.hidden ? "show" : "hide"} amounts.</span>
    </Button>
  );
}

/** Keeps the choice in state and remembers it. */
export function usePrivacyChoice(open: () => DeviceStorage): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(() => readPrivacyChoice(open));
  useEffect(() => {
    writePrivacyChoice(open, hidden);
  }, [hidden, open]);
  return [hidden, setHidden];
}
