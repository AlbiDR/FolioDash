import type { JSX } from "preact";

/**
 * The FolioDash mark: the app icon (public/icons/icon.svg) with its four panels, its light and its sheen, drawn as plain
 * vector shapes so it stays sharp at any size and device pixel ratio. Only the icon's blur filters and inner bevels are
 * left out, because they smear at this size. The amber arc is its own part, so it can move (motion/state-navigation.css).
 */
const TILE =
  "M112 0H400A112 112 0 0 1 512 112V400A112 112 0 0 1 400 512H112A112 112 0 0 1 0 400V112A112 112 0 0 1 112 0Z";
/** The four panels of the tile, each with the top and bottom color of its own gradient. */
const PANELS = [
  {
    id: "brand-panel-top-left",
    d: "M112 0H267A30 30 0 0 1 297 30V191.1A30 30 0 0 1 267 221.1H30A30 30 0 0 1 0 191.1V112A112 112 0 0 1 112 0Z",
    top: "#5a9bff",
    bottom: "#2f64f2",
  },
  {
    id: "brand-panel-top-right",
    d: "M340.9 0H400A112 112 0 0 1 512 112V191.1A30 30 0 0 1 482 221.1H340.9A30 30 0 0 1 310.9 191.1V30A30 30 0 0 1 340.9 0Z",
    top: "#4f8dff",
    bottom: "#2559ea",
  },
  {
    id: "brand-panel-bottom-left",
    d: "M30 235H267A30 30 0 0 1 297 265V482A30 30 0 0 1 267 512H112A112 112 0 0 1 0 400V265A30 30 0 0 1 30 235Z",
    top: "#3f78f6",
    bottom: "#1a46d6",
  },
  {
    id: "brand-panel-bottom-right",
    d: "M340.9 235H482A30 30 0 0 1 512 265V400A112 112 0 0 1 400 512H340.9A30 30 0 0 1 310.9 482V265A30 30 0 0 1 340.9 235Z",
    top: "#356ff0",
    bottom: "#153fcf",
  },
] as const;
const SHEEN = "M0 112A112 112 0 0 1 112 0H400A112 112 0 0 1 512 112V196Q256 250 0 196Z";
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
        {PANELS.map(({ id, top, bottom }) => (
          <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color={top} />
            <stop offset="1" stop-color={bottom} />
          </linearGradient>
        ))}
        <radialGradient id="brand-light" cx="0.22" cy="0.04" r="0.85">
          <stop offset="0" stop-color="#fff" stop-opacity="0.34" />
          <stop offset="0.6" stop-color="#fff" stop-opacity="0.04" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="brand-shade" cx="0.5" cy="0.42" r="0.78">
          <stop offset="0.55" stop-color="#021046" stop-opacity="0" />
          <stop offset="1" stop-color="#021046" stop-opacity="0.42" />
        </radialGradient>
        <linearGradient id="brand-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity="0.22" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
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
      <path d={TILE} fill="#071f86" opacity="0.5" />
      {PANELS.map(({ id, d }) => (
        <path key={id} d={d} fill={`url(#${id})`} />
      ))}
      <path d={TILE} fill="url(#brand-light)" />
      <path d={TILE} fill="url(#brand-shade)" />
      <path d={SHEEN} fill="url(#brand-sheen)" />
      <g transform={PLACE}>
        <g transform="translate(0 10)" fill="#0a2a9c" opacity="0.4">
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
