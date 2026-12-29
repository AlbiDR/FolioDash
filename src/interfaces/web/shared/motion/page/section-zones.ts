import { pastBorder } from "./past-border";

/** A section of the page and where it lies in the document, in pixels. */
export interface SectionPlace {
  readonly id: string;
  readonly top: number;
  readonly bottom: number;
}
/** Where the page starts to belong to a section. */
export interface SectionZone {
  readonly id: string;
  readonly from: number;
}

/** Sections whose tops differ by less than this stand side by side. */
const SAME_ROW = 24;

/**
 * Where each section begins for somebody who scrolls. A section keeps the page from its top to the next one's. Sections
 * that stand side by side share their row: its height is split evenly between them, in the order of the bar, so each has
 * its turn on the way down and again on the way up.
 */
export function sectionZones(places: readonly SectionPlace[]): SectionZone[] {
  const rows: SectionPlace[][] = [];
  for (const place of places.toSorted((one, other) => one.top - other.top)) {
    const row = rows.at(-1);
    if (row?.[0] !== undefined && place.top - row[0].top < SAME_ROW) row.push(place);
    else rows.push([place]);
  }
  return rows.flatMap((row, index) => {
    const from = Math.min(...row.map((place) => place.top));
    const next = rows[index + 1]?.[0]?.top ?? Number.POSITIVE_INFINITY;
    const height = Math.min(next, Math.max(...row.map((place) => place.bottom))) - from;
    return places
      .filter((place) => row.includes(place))
      .map((place, turn) => ({ id: place.id, from: from + (height * turn) / row.length }));
  });
}

/** How far past a border the page scrolls before the section changes: more than a resting finger moves it. */
const SECTION_MARGIN = 16;

/**
 * The section the page is in at the height `line`: the last one that has begun, or the first before any has. The section
 * that is `held` stays until the page is clearly in another one.
 */
export function sectionAt(zones: readonly SectionZone[], line: number, held?: string): string | undefined {
  return pastBorder(
    held,
    SECTION_MARGIN,
    (away) => (zones.findLast((zone) => zone.from <= line + away) ?? zones[0])?.id,
  );
}

/**
 * The height in the document the reader is taken to look at: the middle of the window, which moves to its foot over the
 * last half window of the way, so that the sections at the end of the page have their turn as well.
 */
export function readingLine(scrolled: number, windowHeight: number, pageHeight: number): number {
  const half = windowHeight / 2;
  const way = Math.max(0, pageHeight - windowHeight);
  const last = Math.min(half, way);
  const left = Math.max(0, way - scrolled);
  return scrolled + half + (left < last ? half * (1 - left / last) : 0);
}
