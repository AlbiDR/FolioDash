/*
 * Ported from KokonutUI's switch button (https://kokonutui.com), MIT License, Copyright (c) 2025 kokonutUI.
 * Source: the owner's draft of components/kokonutui/switch-button.tsx (React, Tailwind, View Transitions).
 * The joined track with its two halves follows BoardUI's segmented control (https://boardui.com, MIT License, registry
 * item segmented-control). The track and the thumb are the app's own (shared/motion/flow/), as on every other choice.
 *
 * Kept: the sun and moon icon built from a bitten disc and its rays, each part animated from its old computed pose
 * with the Web Animations API, and the new theme spreading from the pressed half as a circle through a view transition.
 * Departures, recorded in docs/design/ui-system.md: Preact instead of React; FolioDash tokens for colour, shape and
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

/**
 * The theme control in the toolbar, one track with two halves. The icon shows the theme drawn now and switches to the
 * other one; Auto, a toggle, follows the device's theme and moves to it at once. A narrow bar has room for Auto's icon
 * alone; its spoken name stays Auto.
 */
export function ThemeSwitch(props: {
  readonly choice: ThemeChoice;
  readonly shown: DrawnTheme;
  /** The device's own theme, which Auto follows. */
  readonly system: DrawnTheme;
  readonly onChoose: (choice: ThemeChoice) => void;
}): JSX.Element {
  const mask = `${useId()}-moon`;
  const icon = useRef<SVGSVGElement>(null);
  const auto = props.choice === "system";
  const other = otherTheme(props.shown);
  const press = (half: "flip" | "auto", button: HTMLButtonElement): void => {
    const next = nextChoice(half, props.choice, props.shown);
    if (next === props.choice) return;
    const toDark = resolvedTheme(next, props.system === "dark") === "dark";
    const changes = toDark !== (props.shown === "dark");
    // The icon's poses and timings are read now, before the change, so the change itself reads nothing.
    const play = changes
      ? planMorph(snapshot([...(icon.current?.querySelectorAll("[data-part]") ?? [])]), toDark)
      : () => undefined;
    const apply = (): void => {
      props.onChoose(next);
      play();
    };
    // Only a change of theme is revealed; Auto turned off or on with the same theme drawn just moves the thumb.
    if (!changes) apply();
    else revealFrom(button, apply);
  };
  return (
    <div class="theme-split choice-track" role="group" aria-label="Theme" data-auto={auto} data-shows={props.shown}>
      <ChoiceThumb chosen={auto ? 1 : 0} />
      <Button
        level="bare"
        class="theme-half theme-flip"
        data-chosen={auto ? undefined : ""}
        aria-label={`Theme: ${props.shown}. Switch to ${other}`}
        title={`Switch to ${other}`}
        onClick={(event) => {
          press("flip", event.currentTarget);
        }}
      >
        <svg ref={icon} aria-hidden="true" fill="currentColor" width={20} height={20} viewBox="0 0 20 20">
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
      </Button>
      <Button
        level="bare"
        class="theme-half theme-auto"
        aria-label="Auto"
        aria-pressed={auto}
        title={auto ? `Following this device: ${props.system}` : `Follow this device (${props.system})`}
        onClick={(event) => {
          press("auto", event.currentTarget);
        }}
      >
        <Icon name="theme-auto" size={20} />
        <span class="theme-word">Auto</span>
      </Button>
    </div>
  );
}
