import type { JSX } from "preact";

/**
 * The FolioDash mark, drawn as plain vector shapes so it stays sharp at any size and device pixel ratio. The app icon
 * file carries blur filters and an inner bevel that turn to mush at 32px; this keeps the same letters and the amber
 * arc without them, and gives the arc its own part to move (see motion/state-icons.css).
 */
const TILE =
  "M112 0H400A112 112 0 0 1 512 112V400A112 112 0 0 1 400 512H112A112 112 0 0 1 0 400V112A112 112 0 0 1 112 0Z";
const LETTER_F =
  "M66 89L278 89A12 12 0 0 1 290 101L290 131A12 12 0 0 1 278 143L120 143A12 12 0 0 0 108 155L108 214A12 12 0 0 0 120 226L167 226A12 12 0 0 1 179 238L179 268A12 12 0 0 1 167 280L120 280A12 12 0 0 0 108 292L108 398A12 12 0 0 1 96 410L66 410A12 12 0 0 1 54 398L54 101A12 12 0 0 1 66 89Z";
const LETTER_D =
  "M208 160L238 160A12 12 0 0 1 250 172L250 344A12 12 0 0 0 262 356L295 356A96 96 0 0 0 391 260L391 239A96 96 0 0 0 390.8 232.8A12 12 0 0 1 402.8 220L432.8 220A12 12 0 0 1 444.8 231.4A150 150 0 0 1 445 239L445 260A150 150 0 0 1 295 410L208 410A12 12 0 0 1 196 398L196 172A12 12 0 0 1 208 160Z";
const ARC =
  "M321.1 91.3A150 150 0 0 1 435.6 186.8A12 12 0 0 1 424.4 203L391.7 203A12 12 0 0 1 381 196.3A96 96 0 0 0 316.3 145.4A12 12 0 0 1 307 133.7L307 103.1A12 12 0 0 1 321.1 91.3Z";
const PLACE = "translate(59.2 54.608) scale(0.82)";

export function BrandMark(props: { readonly size?: number }): JSX.Element {
  const size = props.size ?? 32;
  return (
    <svg
      class="brand-mark"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      aria-hidden="true"
      shape-rendering="geometricPrecision"
    >
      <defs>
        <linearGradient id="brand-tile" x1="0.15" y1="0" x2="0.55" y2="1">
          <stop offset="0" stop-color="#5fa0ff" />
          <stop offset="0.5" stop-color="#2c5ff2" />
          <stop offset="1" stop-color="#0c32c0" />
        </linearGradient>
        <linearGradient id="brand-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity="0.3" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="brand-letter" gradientUnits="userSpaceOnUse" x1="0" y1="89" x2="0" y2="410">
          <stop offset="0" stop-color="#fff" />
          <stop offset="0.6" stop-color="#f1f6ff" />
          <stop offset="1" stop-color="#cfdcff" />
        </linearGradient>
        <linearGradient id="brand-arc" gradientUnits="userSpaceOnUse" x1="0" y1="89" x2="0" y2="203">
          <stop offset="0" stop-color="#ffe49a" />
          <stop offset="0.5" stop-color="#ffbe3d" />
          <stop offset="1" stop-color="#ff9a0f" />
        </linearGradient>
      </defs>
      <path d={TILE} fill="url(#brand-tile)" />
      <path d={TILE} fill="url(#brand-gloss)" />
      <g transform={PLACE}>
        <g transform="translate(0 10)" fill="#0a2a9c" opacity="0.3">
          <path d={LETTER_F} />
          <path d={LETTER_D} />
        </g>
        <path d={LETTER_F} fill="url(#brand-letter)" />
        <path d={LETTER_D} fill="url(#brand-letter)" />
        <path class="brand-arc" d={ARC} fill="url(#brand-arc)" />
      </g>
    </svg>
  );
}
