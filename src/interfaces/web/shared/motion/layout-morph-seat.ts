/**
 * Where each part of a layout morph is drawn (layout-morph-frames.ts): the whole pixel its box is set on, and where its
 * picture and surface lie inside that box. Pure functions; nothing here touches the page.
 */

/** A box on the page, in the window's coordinates. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export const px = (value: number): string => `${String(Math.round(value * 100) / 100)}px`;

/**
 * Where a part is drawn during the morph. Chromium draws a part's picture on the whole CSS pixel nearest its corner and
 * keeps the rest of the pixel inside the picture, so each line of text in it lands on the device pixel the page then
 * draws it on; a picture placed at the corner itself was drawn a fraction off, and its text jumped a device pixel as the
 * morph ended. Its box is set on the whole pixel at or before the corner, so the part's surface, drawn the fraction
 * `inside` it, at the part's true edge, never starts outside the box; its picture lies `picture` (0 or 1) pixel on, where
 * Chromium rounds up.
 */
export interface Seat {
  readonly x: number;
  readonly y: number;
  readonly inside: { readonly x: number; readonly y: number };
  readonly picture: { readonly x: number; readonly y: number };
}

export function seat(box: Box): Seat {
  const x = Math.floor(box.left);
  const y = Math.floor(box.top);
  return {
    x,
    y,
    inside: { x: box.left - x, y: box.top - y },
    picture: { x: Math.round(box.left) - x, y: Math.round(box.top) - y },
  };
}

/** The transform that sets a box in place (seat). */
export const at = (box: Box): string => {
  const { x, y } = seat(box);
  return `translate(${px(x)}, ${px(y)})`;
};

/** The space a box needs to hold a part, at either end of the change, a fraction of a pixel in (seat). */
export const span = (one: Box, other: Box): { readonly space: number; readonly room: number } => ({
  space: Math.max(one.width + seat(one).inside.x, other.width + seat(other).inside.x),
  room: Math.max(one.height + seat(one).inside.y, other.height + seat(other).inside.y),
});

/** Where a part's picture lies in its box (seat), `from` the corner of what holds it. */
export const pictureAt = (box: Box, from = { x: 0, y: 0 }): string => {
  const { picture } = seat(box);
  return `object-position: ${px(picture.x - from.x)} ${px(picture.y - from.y)};`;
};

/** The clip that shows a part's `box` where it lies in a `space` by `room` one (seat), inset by `edge`. */
export function clip(space: number, room: number, box: Box, radius: number, edge = 0): string {
  const { inside } = seat(box);
  return `inset(${px(inside.y + edge)} ${px(space - box.width - inside.x + edge)} ${px(room - box.height - inside.y + edge)} ${px(inside.x + edge)} round ${px(Math.max(0, radius - edge))})`;
}
