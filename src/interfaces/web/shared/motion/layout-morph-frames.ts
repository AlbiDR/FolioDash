/**
 * The layout morph's drawing (layout-morph.ts), as pure functions: the surface a part draws for itself, read from its
 * computed style, and the rules that move its box, grow or shrink its clip and draw its surface, all on properties the
 * compositor can animate (transform and clip-path). Nothing here touches the page.
 */

import { type Box, at, clip, pictureAt, px, seat, span } from "./layout-morph-seat";

export type { Box } from "./layout-morph-seat";

/** What a part draws around its content: drawn by its morphing box while the morph runs. */
export interface Surface {
  readonly background: string;
  /** Background images, in their own order, or `none`. */
  readonly image: string;
  readonly radius: number;
  /** An even edge, drawn inside the box: a border, or an inset shadow ring. */
  readonly ring: { readonly width: number; readonly color: string } | null;
  /** The outer shadows, as drop-shadow filters, or null. */
  readonly shadow: string | null;
  /** The glass behind a translucent bar, or `none`. */
  readonly backdrop: string;
}

interface Shadow {
  readonly inset: boolean;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly spread: number;
}

/** Splits a list at its top-level commas, so colours such as rgba(…) stay whole. */
export function topLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < list.length; index += 1) {
    const character = list[index];
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    else if (character === "," && depth === 0) {
      parts.push(list.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter((part) => part !== "");
}

/** A computed box-shadow list, each shadow with its colour and lengths. */
export function shadowsOf(value: string): Shadow[] {
  if (value === "none" || value === "") return [];
  return topLevel(value).map((shadow) => {
    const colour = /(rgba?|hsla?|color|oklch|oklab|lab|lch)\([^)]*\)|#[0-9a-f]+|transparent/i.exec(shadow)?.[0] ?? "";
    const lengths = shadow
      .replace(colour, "")
      .match(/-?[\d.]+px/g)
      ?.map((length) => parseFloat(length)) ?? [0, 0];
    return {
      inset: /\binset\b/.test(shadow),
      color: colour === "" ? "currentcolor" : colour,
      x: lengths[0] ?? 0,
      y: lengths[1] ?? 0,
      blur: lengths[2] ?? 0,
      spread: lengths[3] ?? 0,
    };
  });
}

const CLEAR = /^(transparent|rgba\(0, 0, 0, 0\)|rgb\(0 0 0 \/ 0\))$/;

/** The surface a computed style draws, or null for a part with no surface of its own. */
export function surfaceOf(style: CSSStyleDeclaration): Surface | null {
  const background = style.getPropertyValue("background-color");
  const image = style.getPropertyValue("background-image") || "none";
  const backdrop = style.getPropertyValue("backdrop-filter") || "none";
  const shadows = shadowsOf(style.getPropertyValue("box-shadow"));
  const border = parseFloat(style.getPropertyValue("border-top-width")) || 0;
  const ringShadow = shadows.find((shadow) => shadow.inset && shadow.blur === 0 && shadow.spread > 0);
  const ring =
    border > 0 && style.getPropertyValue("border-top-style") !== "none"
      ? { width: border, color: style.getPropertyValue("border-top-color") }
      : ringShadow === undefined
        ? null
        : { width: ringShadow.spread, color: ringShadow.color };
  // A drop shadow cannot shrink its shape as a negative spread does: it blurs as much less and is fainter by the square
  // of that share, measured in Chromium within 3% of the box shadow it stands for at every point, where the full
  // colour drew the hero card's shadow a tenth too dark and the card's shadow jumped lighter as the morph ended.
  const outer = shadows
    .filter((shadow) => !shadow.inset && shadow.blur > 0 && !CLEAR.test(shadow.color))
    .map((shadow) => {
      const blur = Math.max(0, shadow.blur + shadow.spread);
      const color =
        shadow.spread < 0
          ? `color-mix(in srgb, ${shadow.color} ${String(Math.round((blur / shadow.blur) ** 2 * 100))}%, transparent)`
          : shadow.color;
      return `drop-shadow(${String(shadow.x)}px ${String(shadow.y)}px ${String(blur / 2)}px ${color})`;
    });
  const shadow = outer.length === 0 ? null : outer.join(" ");
  if (CLEAR.test(background) && image === "none" && ring === null && shadow === null && backdrop === "none")
    return null;
  return {
    background,
    image,
    radius: parseFloat(style.getPropertyValue("border-top-left-radius")) || 0,
    ring,
    shadow,
    backdrop,
  };
}

/**
 * The rules for a part that fades out where it was, showing its old picture, beneath the parts that morph: over `share`
 * of the change, starting `from` it.
 */
export function leaveRules(name: string, surface: Surface | null, box: Box, share: number, from = 0): string[] {
  const part = (value: number): string => String(Math.round(value * 1000) / 1000);
  const timing =
    from <= 0
      ? `calc(var(--time-page) * ${part(share)}) var(--ease-morph) both`
      : `calc(var(--time-page) * ${part(share)}) var(--ease-morph) calc(var(--time-page) * ${part(from)}) both`;
  return [
    ...morphRules({ name, before: box, after: box, surface, shows: "old", under: true }),
    `:root[data-layout-glide]::view-transition-group(${name}) { z-index: 1; animation: glide-leave ${timing}; }`,
  ];
}

/** How a part is drawn during the morph. */
export interface Morph {
  readonly name: string;
  readonly before: Box;
  readonly after: Box;
  readonly surface: Surface | null;
  /** Which picture is shown: the new one, or the old one for a part that is hidden once the change is made. */
  readonly shows: "new" | "old";
  /** Drawn beneath the other parts: a part that changes row or column passes under them, never over. */
  readonly under: boolean;
}

/**
 * The rules for one part: its box travels from where it was to where it lands (transform), the clip on its picture
 * grows or shrinks from its old size to its new one (clip-path), and its surface is drawn inside that clip, with its
 * even edge as the gap between an outer and an inner clip. Only one picture is drawn, pinned to the box's top left
 * corner and never scaled, so nothing is shown twice.
 */
export function morphRules(morph: Morph): string[] {
  const { name, before, after, surface } = morph;
  const { space, room } = span(before, after);
  const radius = surface?.radius ?? 0;
  const edge = surface?.ring?.width ?? 0;
  const timing = "var(--time-page) var(--ease-morph) both";
  const group = `:root[data-layout-glide]::view-transition-group(${name})`;
  const pair = `:root[data-layout-glide]::view-transition-image-pair(${name})`;
  const shown = `:root[data-layout-glide]::view-transition-${morph.shows}(${name})`;
  const hidden = `:root[data-layout-glide]::view-transition-${morph.shows === "new" ? "old" : "new"}(${name})`;
  const shownBox = morph.shows === "new" ? after : before;
  const images = surface === null || surface.image === "none" ? [] : topLevel(surface.image);
  // Glass is see-through, so its edge cannot lie beneath it: its helpers draw the edge and the shadow (glassRules).
  const glass = surface !== null && surface.backdrop !== "none";
  const layers = [
    ...(surface?.ring && !glass
      ? [{ image: `linear-gradient(${surface.ring.color}, ${surface.ring.color})`, size: "100% 100%" }]
      : []),
    ...images.map((image) => ({ image, size: `${px(shownBox.width)} ${px(shownBox.height)}` })),
  ];
  const { inside } = seat(shownBox);
  const paint = (withLayers: typeof layers): string =>
    surface === null
      ? ""
      : [
          `background-color: ${surface.background};`,
          withLayers.length === 0
            ? "background-image: none;"
            : `background-image: ${withLayers.map((layer) => layer.image).join(", ")}; background-size: ${withLayers.map((layer) => layer.size).join(", ")}; background-position: ${withLayers.map(() => `${px(inside.x)} ${px(inside.y)}`).join(", ")}; background-repeat: no-repeat;`,
        ].join(" ");
  if (morph.shows === "old") {
    // The old picture is taken before any surface is held away (layout-morph.ts), so it carries its own background,
    // edge and shadow: drawing them again would show them twice. Only the glass is added, behind it, as a picture
    // cannot blur what lies under it. Its box travels; its picture keeps its size.
    const glass =
      surface && surface.backdrop !== "none"
        ? ` border-radius: ${px(radius)}; backdrop-filter: ${surface.backdrop};`
        : "";
    return [
      `@keyframes glide-box-${name} { from { transform: ${at(before)}; } to { transform: ${at(after)}; } }`,
      `${group} { width: ${px(before.width + 1)}; height: ${px(before.height + 1)}; transform: ${at(after)}; animation: glide-box-${name} ${timing}; z-index: ${morph.under ? "2" : "3"};${glass} }`,
      `${hidden} { opacity: 0; }`,
      `${shown} { opacity: 1; ${pictureAt(before)} }`,
    ];
  }
  const rules = [
    `@keyframes glide-box-${name} { from { transform: ${at(before)}; } to { transform: ${at(after)}; } }`,
    `@keyframes glide-clip-${name} { from { clip-path: ${clip(space, room, before, radius)}; } to { clip-path: ${clip(space, room, after, radius)}; } }`,
    // Glass blurs what lies behind its box, the other parts included, only from the box itself: the box takes the clip
    // too, so it blurs only inside it.
    glass
      ? `${group} { width: ${px(space)}; height: ${px(room)}; transform: ${at(after)}; clip-path: ${clip(space, room, after, radius)}; animation: glide-box-${name} ${timing}, glide-clip-${name} ${timing}; z-index: ${morph.under ? "2" : "4"}; backdrop-filter: ${surface.backdrop}; }`
      : `${group} { width: ${px(space)}; height: ${px(room)}; transform: ${at(after)}; animation: glide-box-${name} ${timing}; z-index: ${morph.under ? "2" : "3"};${surface?.shadow ? ` filter: ${surface.shadow};` : ""} }`,
    `${pair} { clip-path: ${clip(space, room, after, radius)}; animation: glide-clip-${name} ${timing}; ${paint(layers)} }`,
    // A part that changes size dissolves from its old picture into its new one inside the clip, instead of showing its
    // new layout from the first frame: what the new layout moves (a button at the right edge, a chart redrawn at its
    // new width) would jump there in one frame, and what both pictures draw in the same place stays as it was.
    resized(before, after) && !glass
      ? dissolve(hidden, before, space, room, radius, edge)
      : `${hidden} { opacity: 0; }`,
    `${shown} { opacity: 1; ${pictureAt(after)} }`,
  ];
  if (edge > 0 && !glass) {
    // The surface again on the picture, inside the edge: the gap between the two clips shows the edge.
    rules.push(
      `@keyframes glide-inner-${name} { from { clip-path: ${clip(space, room, before, radius, edge)}; } to { clip-path: ${clip(space, room, after, radius, edge)}; } }`,
      `${shown} { clip-path: ${clip(space, room, after, radius, edge)}; animation: glide-inner-${name} ${timing}; ${paint(layers.filter((layer) => layer.size !== "100% 100%"))} }`,
    );
  }
  return rules;
}

/** Whether a part's box changes size by more than a pixel, so its new layout differs from its old one. */
function resized(before: Box, after: Box): boolean {
  return Math.abs(after.width - before.width) > 1 || Math.abs(after.height - before.height) > 1;
}

/** How much of the change the old picture takes to dissolve into the new one beneath it. */
const DISSOLVE = 0.5;

/**
 * The old picture of a part that changes size, drawn above its new one where it was, fading out on the first part of
 * the change. Its own surface (edge and shadow) is cut away, since the clip draws the surface, so only its content shows.
 */
function dissolve(old: string, before: Box, space: number, room: number, radius: number, edge: number): string {
  const share = String(DISSOLVE);
  return `${old} { opacity: 1; z-index: 1; ${pictureAt(before)} clip-path: ${clip(space, room, before, radius, edge)}; animation: glide-leave calc(var(--time-page) * ${share}) ease-out both; }`;
}

const coordinate = (value: number): string => String(Math.round(value * 100) / 100);

/** A rounded rectangle as one closed path, always with the same commands, so two of them morph into each other. */
function rounded(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const c = coordinate;
  const arc = `A${c(r)} ${c(r)} 0 0 1`;
  return (
    `M${c(x + r)} ${c(y)}H${c(x + width - r)}${arc} ${c(x + width)} ${c(y + r)}V${c(y + height - r)}` +
    `${arc} ${c(x + width - r)} ${c(y + height)}H${c(x + r)}${arc} ${c(x)} ${c(y + height - r)}V${c(y + r)}` +
    `${arc} ${c(x + r)} ${c(y)}Z`
  );
}

/** How far outside its box a glass part's shadow is drawn. */
const SHADE = 200;

/** The helpers that draw a glass part's shadow and edge while it morphs (glassRules). */
export const glassHelpers = (name: string): { readonly shade: string; readonly edge: string } => ({
  shade: `${name}-shade`,
  edge: `${name}-edge`,
});

/**
 * The rules for the two helpers of a glass part, such as the toolbar, while it morphs. Its picture blurs what lies
 * behind it, and a filter on its box for its shadow would leave it nothing to blur, while its edge drawn beneath it
 * would show through: each is drawn by a helper box of its own that morphs with it, on the same keyframes. The shade
 * lies beneath it: an opaque box in its shape casts its shadow, and the box itself is cut away, so only the shadow
 * outside it shows. The edge lies above it: the ring between its outline and one its edge's width inside.
 */
export function glassRules(
  name: string,
  before: Box,
  after: Box,
  surface: Surface,
  /** For a glass part fading in where it lands (arriveRules): its shadow fades in with it, and its own box draws its edge. */
  arriving: string | null = null,
): string[] {
  const { space, room } = span(before, after);
  const radius = surface.radius;
  const timing = "var(--time-page) var(--ease-morph) both";
  const helpers = glassHelpers(name);
  const rules: string[] = [];
  const pseudo = (kind: string, helper: string): string =>
    `:root[data-layout-glide]::view-transition-${kind}(${helper})`;
  const box = (helper: string, z: number, extra = ""): string =>
    `${pseudo("group", helper)} { width: ${px(space)}; height: ${px(room)}; transform: ${at(after)}; animation: ${arriving ?? `glide-box-${name} ${timing}`}${extra}; z-index: ${String(z)}; }`;
  if (surface.shadow !== null) {
    const outside = (part: Box): string => {
      const { inside } = seat(part);
      return `path(evenodd, "M${String(-SHADE)} ${String(-SHADE)}H${coordinate(space + SHADE)}V${coordinate(room + SHADE)}H${String(-SHADE)}Z${rounded(inside.x, inside.y, part.width, part.height, radius)}")`;
    };
    rules.push(
      `@keyframes glide-hole-${name} { from { clip-path: ${outside(before)}; } to { clip-path: ${outside(after)}; } }`,
      box(helpers.shade, 3, `, glide-hole-${name} ${timing}`),
      `${pseudo("group", helpers.shade)} { filter: ${surface.shadow}; clip-path: ${outside(after)}; }`,
      `${pseudo("image-pair", helpers.shade)} { clip-path: ${clip(space, room, after, radius)}; animation: glide-clip-${name} ${timing}; background-color: black; }`,
      `${pseudo("new", helpers.shade)} { opacity: 0; }`,
    );
  }
  if (surface.ring !== null && arriving === null) {
    const edge = surface.ring.width;
    const ring = (part: Box): string => {
      const { x, y } = seat(part).inside;
      return `path(evenodd, "${rounded(x, y, part.width, part.height, radius)}${rounded(x + edge, y + edge, part.width - 2 * edge, part.height - 2 * edge, radius - edge)}")`;
    };
    rules.push(
      `@keyframes glide-edge-${name} { from { clip-path: ${ring(before)}; } to { clip-path: ${ring(after)}; } }`,
      box(helpers.edge, 5),
      `${pseudo("image-pair", helpers.edge)} { clip-path: ${ring(after)}; animation: glide-edge-${name} ${timing}; background-color: ${surface.ring.color}; }`,
      `${pseudo("new", helpers.edge)} { opacity: 0; }`,
    );
  }
  return rules;
}

/** How a part arriving fades in: from `from` of the way through the change, over the rest of it (arriveRules). */
export function arrival(from: number): string {
  const share = (value: number): string => String(Math.round(value * 1000) / 1000);
  return from <= 0
    ? "glide-arrive var(--time-page) var(--ease-arrive) both"
    : `glide-arrive calc(var(--time-page) * ${share(1 - from)}) var(--ease-arrive) calc(var(--time-page) * ${share(from)}) both`;
}

/**
 * The rules for a part that fades in where it lands, beneath the parts that morph and above those leaving: one that came into view, or one
 * that changed its row or column. It starts `from` of the way through the change and fades in over the rest, on the
 * arrival curve, which is mostly in early: it meets a part leaving on the soft morph curve, which is mostly still there,
 * so the two fades fill the place between them.
 */
export function arriveRules(name: string, surface: Surface | null, box: Box, from = 0): string[] {
  const radius = surface?.radius ?? 0;
  const images = surface === null || surface.image === "none" ? [] : topLevel(surface.image);
  const timing = arrival(from);
  // Glass blurs what lies behind it from its own box, clipped to the part (morphRules); its shadow fades in with it
  // from a helper (glassRules).
  const glass =
    surface !== null && surface.backdrop !== "none"
      ? ` clip-path: ${clip(span(box, box).space, span(box, box).room, box, radius)}; backdrop-filter: ${surface.backdrop};`
      : "";
  const { space, room } = span(box, box);
  const { inside } = seat(box);
  // The picture's frame lies on the part's true edge, so its surface and its edge are drawn there; the picture inside it
  // lies where Chromium places it (seat).
  return [
    `:root[data-layout-glide]::view-transition-group(${name}) { width: ${px(space)}; height: ${px(room)}; transform: ${at(box)}; z-index: 2; animation: ${timing};${glass} }`,
    `:root[data-layout-glide]::view-transition-image-pair(${name}) { inset: auto; left: ${px(inside.x)}; top: ${px(inside.y)}; width: ${px(box.width)}; height: ${px(box.height)}; clip-path: inset(0 round ${px(radius)});${
      surface === null
        ? ""
        : ` background-color: ${surface.background};${images.length === 0 ? "" : ` background-image: ${images.join(", ")}; background-size: ${images.map(() => `${px(box.width)} ${px(box.height)}`).join(", ")}; background-repeat: no-repeat;`}${surface.ring ? ` box-shadow: inset 0 0 0 ${px(surface.ring.width)} ${surface.ring.color};` : ""}`
    } }`,
    `:root[data-layout-glide]::view-transition-new(${name}) { opacity: 1; ${pictureAt(box, inside)} }`,
  ];
}

/** The eased progress of a CSS cubic-bezier(x1, y1, x2, y2) curve at `time`, both from 0 to 1. */
export function eased(curve: readonly number[], time: number): number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = curve;
  const at = (one: number, two: number, t: number): number =>
    3 * one * t * (1 - t) ** 2 + 3 * two * t ** 2 * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 30; step += 1) {
    const middle = (low + high) / 2;
    if (at(x1, x2, middle) < time) low = middle;
    else high = middle;
  }
  return at(y1, y2, (low + high) / 2);
}

const overlaps = (one: Box, other: Box): boolean =>
  one.left < other.left + other.width - 1 &&
  other.left < one.left + one.width - 1 &&
  one.top < other.top + other.height - 1 &&
  other.top < one.top + one.height - 1;

/**
 * How far through the change, from 0 to 1, the boxes that morph no longer cover `spot`: a part arriving there waits
 * until then, so it never fades in beneath a card still passing over it. Each box goes from where it was to where it
 * lands along `curve`, its place and its size alike.
 */
export function clearOf(
  spot: Box,
  movers: readonly { readonly before: Box; readonly after: Box }[],
  curve: readonly number[],
): number {
  const steps = 40;
  let clear = 0;
  for (let step = 0; step <= steps; step += 1) {
    const progress = eased(curve, step / steps);
    const between = (one: number, other: number): number => one + (other - one) * progress;
    const covered = movers.some(({ before, after }) =>
      overlaps(spot, {
        left: between(before.left, after.left),
        top: between(before.top, after.top),
        width: between(before.width, after.width),
        height: between(before.height, after.height),
      }),
    );
    if (covered) clear = Math.min(1, (step + 1) / steps);
  }
  return clear;
}
