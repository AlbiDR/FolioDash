import type { DeviceStorage } from "../../shared/ui/storage/device-storage";
import { type ComponentChildren, type JSX, createContext } from "preact";
import { useCallback, useContext, useEffect, useState } from "preact/hooks";
import type { EuroCents } from "../../../../core/values/money";
import { AnimatedFigure } from "../figures/animated-figure";
import { MASK, amountText, readPrivacyChoice, writePrivacyChoice } from "./privacy-choice";
import { PrivacyEye, useEyeMotion } from "./privacy-eye";
import { NO_AMOUNT } from "../missing-value";
import { Button } from "../../shared/controls/actions/button";

const PrivacyContext = createContext(true);
const RevealContext = createContext<() => void>(() => undefined);
const ChoiceContext = createContext<(hidden: boolean) => void>(() => undefined);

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
 * The attributes of a text field the person types an amount, or a count that tells one, into. While amounts are hidden the field shows the mask,
 * cannot be typed into, and a press, Enter or Space shows the amounts again, so a typed figure is never on screen under the
 * privacy choice. `reveal` replaces the provider's, for a screen that already has its own.
 */
export function useMaskedAmountInput(reveal?: () => void): (value: string) => {
  readonly value: string;
  readonly readOnly: boolean;
  readonly "aria-readonly": boolean;
  readonly onClick: () => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
} {
  const hidden = usePrivacy();
  const reveals = useContext(RevealContext);
  const show = (): void => {
    (reveal ?? reveals)();
  };
  return (value) => ({
    value: hidden ? MASK : value,
    readOnly: hidden,
    "aria-readonly": hidden,
    onClick: () => {
      if (hidden) show();
    },
    onKeyDown: (event) => {
      if (!hidden || (event.key !== "Enter" && event.key !== " ")) return;
      // A hidden figure is shown first, never submitted unseen.
      event.preventDefault();
      show();
    },
  });
}

/**
 * An amount that follows the privacy choice. Shown and hidden occupy the same
 * fixed width (set in CSS, never taken from the figure), so switching does not
 * move anything, and the width does not reveal how large the number is. A hidden
 * amount is announced as hidden, not read out. Its text is the mask in the frame of the press; the way there is drawn
 * over it (veil/veil.ts) and shows nothing of the amount.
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
  const signed = props.signed === true;
  return (
    <AnimatedFigure
      class={`${signed ? "amount signed" : "amount"}${props.cents === null ? " empty" : ""}`}
      text={props.cents === null ? (props.empty ?? "-") : amountText(props.cents, hidden, signed)}
      // A word given for an empty amount ("Blank") is read as it is; the dash is named instead.
      {...(props.cents === null && props.empty === undefined ? { missing: NO_AMOUNT } : {})}
    />
  );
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
  const { icon, ...glance } = useEyeMotion(props.hidden);
  return (
    <Button
      level="bare"
      class="privacy-toggle"
      aria-pressed={props.hidden}
      onClick={() => {
        props.onChange(!props.hidden);
      }}
      {...glance}
    >
      <span ref={icon} class="privacy-icon">
        <PrivacyEye />
      </span>
      <span class="toggle-label">{props.hidden ? "Amounts hidden" : "Amounts shown"}</span>
      <span class="visually-hidden">. Press to {props.hidden ? "show" : "hide"} amounts.</span>
    </Button>
  );
}

/** Keeps the choice in state and remembers it. */
function usePrivacyChoice(open: () => DeviceStorage): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(() => readPrivacyChoice(open));
  useEffect(() => {
    writePrivacyChoice(open, hidden);
  }, [hidden, open]);
  return [hidden, setHidden];
}

/** Sets the choice, for the one control that hides as well as shows. */
export function useSetPrivacy(): (hidden: boolean) => void {
  return useContext(ChoiceContext);
}

/**
 * Holds the choice for the whole app. It stands around the app and not in it: a press then runs only what reads the
 * choice, because the app inside is the same one it was. Kept in the app itself, every press ran every part of the page.
 */
export function PrivacyChoice(props: {
  readonly storage: () => DeviceStorage;
  readonly children: ComponentChildren;
}): JSX.Element {
  const [hidden, setHidden] = usePrivacyChoice(props.storage);
  const reveal = useCallback(() => {
    setHidden(false);
  }, [setHidden]);
  return (
    <ChoiceContext.Provider value={setHidden}>
      <PrivacyProvider hidden={hidden} onReveal={reveal}>
        {props.children}
      </PrivacyProvider>
    </ChoiceContext.Provider>
  );
}
