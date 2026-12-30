/*
 * Ported from KokonutUI's switch button (https://kokonutui.com), MIT License, Copyright (c) 2025 kokonutUI.
 * Source: the owner's draft of components/kokonutui/switch-button.tsx (React, Tailwind, View Transitions).
 * The joined track with its two halves follows BoardUI's segmented control (https://boardui.com, MIT License, registry
 * item segmented-control). The track and the thumb are the app's own (shared/motion/flow/), as on every other choice.
 *
 * Kept: the sun and moon icon built from a bitten disc and its rays, each part animated from its old computed pose
 * with the Web Animations API, and the new theme spreading from the pressed half as a circle through a view transition.
 * Departures, recorded in docs/design/ui-history.md: Preact instead of React; FolioDash tokens for colour, shape and
 * every duration and easing instead of Tailwind classes and literal milliseconds; two halves, as the owner chose: the
 * icon flips between light and dark, and Auto follows the device; the theme lives in the color-scheme meta tag (shared/tokens.css) instead of a
 * `dark` class; named view-transition elements are unnamed during the reveal so the toolbar and sidebar are revealed
 * with the page; no reveal while a page transition runs; ten rays instead of eight, and the sun and moon of the design's
 * icon set. The moon at rest is that set's own drawing, whose soft tips a bitten disc cannot have: it takes the disc's
 * place when the morph has ended.
 */
import type { JSX } from "preact";
import { useId, useRef } from "preact/hooks";
import { type DrawnTheme, type ThemeChoice, otherTheme, resolvedTheme } from "../platform/system-theme";
import { planMorph, revealFrom, snapshot } from "./theme-morph";
import "./theme-switch.css";
import { Button } from "../../shared/controls/actions/button";
import { IconButton } from "../../shared/controls/actions/icon-button";
import { ChoiceThumb } from "../../shared/motion/flow/choice-thumb";
import { DRAWINGS, ECLIPSE } from "../../shared/ui/drawings/icon-drawings";
import { Icon } from "../../shared/ui/icons";

const RAYS = Object.entries(DRAWINGS.sun[20]).filter(([name]) => name.startsWith("ray-"));
const { middle, bite } = ECLIPSE;

/** What each half of the control chooses: the icon the opposite theme, Auto the device's theme or, when on, off again. */
export function nextChoice(half: "flip" | "auto", choice: ThemeChoice, shown: DrawnTheme): ThemeChoice {
  if (half === "flip") return otherTheme(shown);
  // Turning Auto off keeps the theme on screen, now chosen.
  return choice === "system" ? shown : "system";
}

/** What the one button of a very narrow bar chooses next: light, dark, Auto and round again. */
export function nextInTurn(choice: ThemeChoice): ThemeChoice {
  return choice === "light" ? "dark" : choice === "dark" ? "system" : "light";
}

/** The icon of the theme drawn now, the sun or the moon, which morph into each other (theme-morph.ts). */
function SunAndMoon(): JSX.Element {
  const mask = `${useId()}-moon`;
  return (
    <svg class="theme-sky" aria-hidden="true" fill="currentColor" width={20} height={20} viewBox="0 0 20 20">
      <mask id={mask}>
        <rect fill="white" height="28" width="28" x="-4" y="-4" />
        <circle class="theme-bite" cx={bite.x} cy={bite.y} data-part="bite" fill="black" r={bite.r} />
      </mask>
      <g class="theme-eclipse" data-part="eclipse" mask={`url(#${mask})`}>
        <circle class="theme-disc" cx={middle} cy={middle} data-part="disc" r={ECLIPSE.disc} />
      </g>
      <path class="theme-moon" data-part="moon" d={DRAWINGS.moon[20].disc.d} />
      {RAYS.map(([name, ray]) => (
        <path key={name} class="theme-ray" data-part={name} d={ray.d} />
      ))}
    </svg>
  );
}

/**
 * The theme control in the toolbar, one track with two halves. The icon shows the theme drawn now and switches to the
 * other one; Auto, a toggle, follows the device's theme and moves to it at once. A narrow bar has room for Auto's icon
 * alone; its spoken name stays Auto. In a very narrow one a single button takes the place of the track and goes through
 * light, dark and Auto in turn (owner, 2026-12-29). The stylesheet shows one or the other, by the room in the bar.
 */
export function ThemeSwitch(props: {
  readonly choice: ThemeChoice;
  readonly shown: DrawnTheme;
  /** The device's own theme, which Auto follows. */
  readonly system: DrawnTheme;
  readonly onChoose: (choice: ThemeChoice) => void;
}): JSX.Element {
  const track = useRef<HTMLDivElement>(null);
  const auto = props.choice === "system";
  const other = otherTheme(props.shown);
  const turn = nextInTurn(props.choice);
  const nameOf = (choice: ThemeChoice): string => (choice === "system" ? "Auto" : choice);
  const press = (next: ThemeChoice, button: HTMLButtonElement, turns = true): void => {
    if (next === props.choice) return;
    const toDark = resolvedTheme(next, props.system === "dark") === "dark";
    const changes = toDark !== (props.shown === "dark");
    // The icon's poses and timings are read now, before the change, so the change itself reads nothing.
    const play = changes
      ? planMorph(
          snapshot([...(track.current?.parentElement?.querySelectorAll(".theme-sky [data-part]") ?? [])]),
          toDark,
        )
      : () => undefined;
    const apply = (): void => {
      props.onChoose(next);
      play();
    };
    // Only a change of theme is revealed; Auto turned off or on with the same theme drawn just moves the thumb.
    if (!changes) apply();
    else revealFrom(button, apply, turns);
  };
  return (
    <>
      <div
        ref={track}
        class="theme-split choice-track"
        role="group"
        aria-label="Theme"
        data-auto={auto}
        data-shows={props.shown}
      >
        <ChoiceThumb chosen={auto ? 1 : 0} />
        <Button
          level="bare"
          class="theme-half theme-flip"
          data-chosen={auto ? undefined : ""}
          aria-label={`Theme: ${props.shown}. Switch to ${other}`}
          title={`Switch to ${other}`}
          onClick={(event) => {
            press(nextChoice("flip", props.choice, props.shown), event.currentTarget);
          }}
        >
          <SunAndMoon />
        </Button>
        <Button
          level="bare"
          class="theme-half theme-auto"
          aria-label="Auto"
          aria-pressed={auto}
          title={auto ? `Following this device: ${props.system}` : `Follow this device (${props.system})`}
          onClick={(event) => {
            press(nextChoice("auto", props.choice, props.shown), event.currentTarget);
          }}
        >
          <Icon name="theme-auto" size={20} />
          <span class="theme-word">Auto</span>
        </Button>
      </div>
      <IconButton
        class="theme-one"
        label={`Theme: ${nameOf(props.choice)}. Switch to ${nameOf(turn)}`}
        title={auto ? `Following this device: ${props.system}` : `Switch to ${nameOf(turn)}`}
        data-auto={auto}
        data-shows={props.shown}
        onClick={(event) => {
          press(turn, event.currentTarget, false);
        }}
      >
        <SunAndMoon />
        <Icon name="theme-auto" size={20} />
      </IconButton>
    </>
  );
}
