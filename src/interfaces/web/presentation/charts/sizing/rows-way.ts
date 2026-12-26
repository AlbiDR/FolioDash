import { useLayoutEffect, useState } from "preact/hooks";
import { boxOf } from "./chart-frame";
import { linesOf } from "./card-measure";

/** How much higher than its rows the room around them stands while it glides; nothing at rest. */
export function roomLeft(rows: Element | null): number {
  const room = rows?.parentElement ?? null;
  return rows === null || room === null ? 0 : boxOf(room).bottom - boxOf(rows).bottom;
}

/**
 * Counts the lines of rows that were replaced, and what the space in place now adds to them: it is set per line, so
 * another number of lines holds another sum of it.
 */
export function recountSpread(rows: HTMLElement): number {
  const lines = linesOf(rows);
  const pad = parseFloat(rows.style.getPropertyValue("--spread-pad"));
  if (pad > 0) rows.setAttribute("data-spread-applied", String(pad * lines));
  return lines;
}

/** Calls `changed`, which the plot's sizing sets, before the paint of a render that gives the card's rows another `key`. */
export function useRowsChange(key: string | undefined): { changed: () => void } {
  const [rows] = useState({ key, changed: (): void => undefined });
  useLayoutEffect(() => {
    if (rows.key === key) return;
    rows.key = key;
    rows.changed();
  }, [key]);
  return rows;
}

/**
 * The plot's way while the room around the card's rows glides from one height to another (a month with more or fewer
 * funds). That glide is the motion: the plot takes on each of its frames, before it is painted, the same share of its own
 * way, so the two end together and the card goes straight from its old height to its new one.
 */
export function createRowsWay(draw: (plot: number, there: boolean) => void) {
  let way: { readonly room: Element; readonly from: number; readonly to: number; start: number | null } | null = null;
  const end = (): void => {
    way = null;
    observer.disconnect();
  };
  const observer = new ResizeObserver(() => {
    if (way === null) return;
    const { room, from, to } = way;
    const { top, height } = room.getBoundingClientRect();
    const goal = (room.lastElementChild?.getBoundingClientRect().bottom ?? top + height) - top;
    way.start ??= height;
    const ahead = Math.abs(goal - way.start) < 1 ? 0 : (goal - height) / (goal - way.start);
    const there = Math.abs(goal - height) <= 0.5;
    if (there) end();
    draw(from + (to - from) * Math.min(1, Math.max(0, 1 - ahead)), there);
  });
  return {
    /** Nothing else sets the plot's height while this is true. */
    running: (): boolean => way !== null,
    begin(room: Element, from: number, to: number): void {
      way = { room, from, to, start: null };
      observer.observe(room);
    },
    end,
  };
}
