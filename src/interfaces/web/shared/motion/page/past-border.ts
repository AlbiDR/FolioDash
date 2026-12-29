/**
 * What is chosen at a place that moves, such as the section or the date being read, without flipping at a border (UXC-18).
 * What is `held` stays until the place is `margin` past the border, so a hand or a page that trembles on it changes
 * nothing. `chosenAt` says what would be chosen that far from the place. With nothing held, the place itself decides.
 *
 * @catalogue Motion
 * @instead choosing by one exact border while a pointer moves or the page scrolls
 */
export function pastBorder<T>(held: T | null | undefined, margin: number, chosenAt: (away: number) => T): T {
  const next = chosenAt(0);
  if (held === null || held === undefined || next === held) return next;
  return chosenAt(-margin) === held || chosenAt(margin) === held ? held : next;
}

/**
 * The same for the nearest of several things (UXC-18): whether what is held stays although something else is a little
 * nearer. `apart` is how far the two lie from each other. Between close ones the margin shrinks, so whatever the place is
 * exactly on is always chosen and nothing on the way is passed over.
 *
 * @catalogue Motion
 * @instead choosing the nearest by exact distance while a pointer moves
 */
export function staysNearest(toHeld: number, toNext: number, apart: number, margin: number): boolean {
  return toHeld - toNext <= Math.min(2 * margin, apart / 2, (toHeld + toNext) / 2);
}
