import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { LeavingRow } from "../leaving-rows";
import { cameFromAnotherPage, REST_MS } from "./page-settled";

/** As many rows as fill the tallest window the app is used in. */
const NEAR = 48;

/**
 * Which rows of a long list to draw at once. The near ones are always drawn, and so is a row that is drawn already and
 * stays. A far row that is new comes a moment later, and one that leaves goes without a fade: nobody sees either.
 */
export function nearRows<T>(
  rows: readonly LeavingRow<T>[],
  keyOf: (item: T) => string,
  drawn: ReadonlySet<string>,
): readonly LeavingRow<T>[] {
  if (rows.length <= NEAR) return rows;
  return rows.filter((row, index) => index < NEAR || (!row.leaving && drawn.has(keyOf(row.item))));
}

/**
 * Draws the rows near the top of a long list at once, and the far ones when the movement of the press is over, so a
 * press is answered at once however long the list is. Afterwards every row is there, for the page's own search and for
 * a screen reader. A page the app opens with has its whole list from the first frame. `changeKey` changes with what is listed. For a list that is changed from its top.
 *
 * @catalogue Motion
 * @instead a press that waits for a long list
 */
export function useNearRows<T>(
  rows: readonly LeavingRow<T>[],
  keyOf: (item: T) => string,
  changeKey: string,
): readonly LeavingRow<T>[] {
  const drawn = useRef<ReadonlySet<string>>(new Set());
  // Counted, not named: a list that is chosen again is a new turn.
  const turn = useRef({ key: changeKey, count: 0 });
  if (turn.current.key !== changeKey) turn.current = { key: changeKey, count: turn.current.count + 1 };
  const now = turn.current.count;
  const [rested, setRested] = useState(() => (cameFromAnotherPage() ? -1 : 0));
  const shown = rested === now ? rows : nearRows(rows, keyOf, drawn.current);
  useLayoutEffect(() => {
    drawn.current = new Set(shown.map((row) => keyOf(row.item)));
  }, [shown]);
  const waiting = shown.length < rows.length;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => {
      setRested(now);
    }, REST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [waiting, now]);
  return shown;
}
