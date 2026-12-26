import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";
import { useColumnCount } from "../../shared/motion/column-count";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { useStepCamera } from "../../shared/motion/step/step-camera";
import type { HoldingsSort } from "./model/holdings-sort";
import type { OverviewFund } from "./model/overview-model";
import { useArrivingKeys } from "../../shared/motion/arriving-rows";

/** The boxes a re-sort or a search moves: one per fund, at every width, and the note of a search that finds none. */
const GLIDING_ROWS = ".holdings-list > li, .search-empty";
/** What moves here shares one clock: the boxes, the card's height and the row at its foot. */
const TIME = "--time-notice";
const CURVE = "--ease-morph";
const NOTE = ["note"] as const;

/**
 * Keeps the row at the foot of the card on the card's lower edge while the height eases. Call it after the height glide:
 * the card is then drawn at the height it comes from, and the row already stands at the place it goes to. An inert row
 * is anchored to the edge by its style and rides along by itself.
 */
function useFootRide(card: RefObject<HTMLElement | null>, changeKey: string): void {
  const [state] = useState(() => ({ motion: createMotion(), key: changeKey }));
  useLayoutEffect(() => {
    if (state.key === changeKey) return;
    state.key = changeKey;
    const box = card.current;
    const foot = box?.querySelector<HTMLElement>(":scope > .recent-fund-history");
    if (box == null || foot == null) return;
    state.motion.stop(foot);
    if (foot.inert) return;
    const style = getComputedStyle(box);
    const edge = box.getBoundingClientRect().bottom - Number.parseFloat(style.paddingBottom);
    const way = edge - foot.getBoundingClientRect().bottom;
    if (Math.abs(way) < 2) return;
    state.motion.play(
      foot,
      // style-allow layout-motion: moved by layout like the edge it rides on, or Safari draws the two a frame apart
      [{ bottom: `${(-way).toFixed(2)}px` }, { bottom: "0px" }],
      timingFrom(style, TIME, CURVE),
    );
  });
}

/**
 * How the Holdings card moves when what it lists changes, all of it from the frame of the change and on one clock: new
 * boxes fade in, boxes that leave fade where they stood and give up their room at once, surviving boxes glide to their
 * new places and the card eases to its new height with its last row on its edge. A change in the number of columns,
 * which the card's width brings (the sidebar sliding, a window resize), moves the boxes the same way.
 */
export function useHoldingsMotion(
  card: RefObject<HTMLElement | null>,
  input: {
    readonly funds: readonly OverviewFund[];
    readonly listedFunds: readonly OverviewFund[];
    readonly query: string;
    readonly holdingsSort: HoldingsSort | null;
    /** A search that finds nothing says so in a note. */
    readonly nothingFound?: boolean;
  },
) {
  const { listedFunds, query, holdingsSort, nothingFound = false } = input;
  const columns = useColumnCount(card, ".holdings-list");
  // Funds a search returned fade in; a box that stays is never faded again.
  const isins = listedFunds.map((fund) => fund.isin);
  const fresh = useArrivingKeys(isins);
  const list = useLeavingRows(listedFunds, (fund) => fund.isin, TIME);
  const leaving: ReadonlySet<string> = new Set(list.rows.filter((row) => row.leaving).map((row) => row.item.isin));
  const note = useLeavingRows(nothingFound ? NOTE : [], (name) => name, TIME).rows[0];
  const change = JSON.stringify([holdingsSort, query, isins, columns]);
  // First, because it takes the room of what leaves: the height the change ends at is then known in its first frame.
  useRowGlide(card, GLIDING_ROWS, change, Infinity, { clock: [TIME, CURVE], leaving: ".row-leaving", columns });
  useHeightGlide(card, change, Infinity, [TIME, CURVE]);
  useFootRide(card, change);
  return {
    fresh,
    funds: list.rows.map((row) => row.item),
    leaving,
    note,
  };
}

const WORD = [".holdings-sort-field"] as const;

/**
 * How the sort button takes another order: the old word goes out as a picture while the new one comes in from the side of
 * its place in the list, and the button eases to its new width with them, from the width it is drawn at.
 */
export function useSortMotion(face: RefObject<HTMLElement | null>, place: number): void {
  const [state] = useState(() => ({ motion: createMotion(), place, width: 0 }));
  const widthOf = (node: HTMLElement): number => Number.parseFloat(getComputedStyle(node).width);
  // Read while rendering, the last moment the button still holds the old word.
  if (state.place !== place && face.current !== null) state.width = widthOf(face.current);
  useLayoutEffect(() => {
    const node = face.current;
    if (state.place === place || node === null) return;
    state.place = place;
    state.motion.stop(node);
    const width = widthOf(node);
    if (Math.abs(width - state.width) < 1) return;
    state.motion.play(
      node,
      // style-allow layout-motion: the button is as wide as its word, and a scale would draw the word and its corners wrong
      [{ width: `${String(state.width)}px` }, { width: `${String(width)}px` }],
      timingFrom(getComputedStyle(node), TIME, CURVE),
    );
  }, [place]);
  // Sorted as text, so the first of the list, which has no order of its own, comes before the others. The word is no amount.
  useStepCamera(face, String(place + 1).padStart(2, "0"), WORD, false);
}
