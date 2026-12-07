/*
 * Ported from KokonutUI's switch button (https://kokonutui.com), MIT License, Copyright (c) 2025 kokonutUI.
 * Source: the owner's draft of components/kokonutui/switch-button.tsx (React, Tailwind, View Transitions).
 * The joined track and its gliding thumb follow BoardUI's segmented control (https://boardui.com, MIT License,
 * registry item segmented-control): a tinted track, the chosen half on a raised surface that slides between halves.
 *
 * Kept: the sun and moon icon built from a bitten disc and eight rays, each part animated from its old computed pose
 * with the Web Animations API, and the new theme spreading from the pressed half as a circle through a view transition.
 * Departures, recorded in docs/design/ui-system.md: Preact instead of React; FolioDash tokens for colour, shape and
 * every duration and easing instead of Tailwind classes and literal milliseconds; two halves, as the owner chose: the
 * icon flips between light and dark, and Auto follows the device; the thumb's place is set in CSS from the halves'
 * equal widths instead of measured; the theme lives in the color-scheme meta tag (shared/tokens.css) instead of a
 * `dark` class; named view-transition elements are unnamed during the reveal so the toolbar and sidebar are revealed
 * with the page; no reveal while a page transition runs.
 */
import type { JSX } from "preact";
import { useId, useRef } from "preact/hooks";
import { planMorph, revealFrom, snapshot } from "./theme-morph";
import "./theme-switch.css";

export type ThemeOption = "system" | "light" | "dark";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const RAYS = RAY_ANGLES.map((deg) => {
  const rad = (deg * Math.PI) / 180;
  const at = (r: number) => ({
    x: Number((12 + r * Math.cos(rad)).toFixed(2)),
    y: Number((12 + r * Math.sin(rad)).toFixed(2)),
  });
  return { deg, from: at(7.5), to: at(10) };
});

/** What each half of the control chooses: the icon the opposite theme, Auto the device's theme or, when on, off again. */
export function nextChoice(half: "flip" | "auto", choice: ThemeOption, shown: "light" | "dark"): ThemeOption {
  if (half === "flip") return shown === "dark" ? "light" : "dark";
  // Turning Auto off keeps the theme on screen, now chosen.
  return choice === "system" ? shown : "system";
}

/**
 * The theme control in the toolbar, one track with two halves. The icon shows the theme drawn now and switches to the
 * other one; Auto, a toggle, follows the device's theme and moves to it at once.
 */
export function ThemeSwitch(props: {
  readonly choice: ThemeOption;
  readonly shown: "light" | "dark";
  /** The device's own theme, which Auto follows. */
  readonly system: "light" | "dark";
  readonly onChoose: (choice: ThemeOption) => void;
}): JSX.Element {
  const mask = `${useId()}-moon`;
  const icon = useRef<SVGSVGElement>(null);
  const auto = props.choice === "system";
  const other = props.shown === "dark" ? "light" : "dark";
  const press = (half: "flip" | "auto", button: HTMLButtonElement): void => {
    const next = nextChoice(half, props.choice, props.shown);
    if (next === props.choice) return;
    const toDark = next === "dark" || (next === "system" && props.system === "dark");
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
    <div class="theme-split" role="group" aria-label="Theme" data-auto={auto} data-shows={props.shown}>
      <span class="theme-thumb" aria-hidden="true" />
      <button
        type="button"
        class="theme-half theme-flip"
        aria-label={`Theme: ${props.shown}. Switch to ${other}`}
        title={`Switch to ${other}`}
        onClick={(event) => {
          press("flip", event.currentTarget);
        }}
      >
        <svg ref={icon} aria-hidden="true" fill="none" width={20} height={20} viewBox="0 0 24 24">
          <mask id={mask}>
            <rect fill="white" height="32" width="32" x="-4" y="-4" />
            <circle class="theme-bite" cx="17" cy="7" data-part="bite" fill="black" r="7.5" />
          </mask>
          <g mask={`url(#${mask})`}>
            <circle class="theme-disc" cx="12" cy="12" data-part="disc" fill="currentColor" r="4.75" />
          </g>
          <g stroke="currentColor" stroke-linecap="round" stroke-width="2">
            {RAYS.map((ray, index) => (
              <line
                key={ray.deg}
                class="theme-ray"
                data-index={index}
                data-part="ray"
                x1={ray.from.x}
                x2={ray.to.x}
                y1={ray.from.y}
                y2={ray.to.y}
              />
            ))}
          </g>
        </svg>
      </button>
      <button
        type="button"
        class="theme-half theme-auto"
        aria-pressed={auto}
        title={auto ? `Following this device: ${props.system}` : `Follow this device (${props.system})`}
        onClick={(event) => {
          press("auto", event.currentTarget);
        }}
      >
        Auto
      </button>
    </div>
  );
}
