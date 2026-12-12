import type { RefObject } from "preact";
import { useColumnCount } from "../../shared/motion/column-count";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import type { HoldingsSort } from "./model/holdings-sort";
import type { OverviewFund } from "./model/overview-model";
import { useArrivingKeys } from "../../shared/motion/arriving-rows";

/** The boxes a re-sort or a search moves: one per fund, at every width. */
const GLIDING_ROWS = ".holdings-list > li";

/**
 * How the Holdings card moves when what it lists changes: new boxes fade in, boxes that leave stay while they fade,
 * surviving boxes glide to their new places and the card eases to its new height. A change in the number of columns,
 * which the card's width brings (the sidebar sliding, a window resize), moves the boxes the same way.
 */
export function useHoldingsMotion(
  card: RefObject<HTMLElement | null>,
  input: {
    readonly funds: readonly OverviewFund[];
    readonly listedFunds: readonly OverviewFund[];
    readonly query: string;
    readonly holdingsSort: HoldingsSort | null;
  },
) {
  const { listedFunds, query, holdingsSort } = input;
  const columns = useColumnCount(card, ".holdings-list");
  // Funds a search returned fade in; a box that stays is never faded again.
  const fresh = useArrivingKeys(listedFunds.map((fund) => fund.isin));
  // Boxes that leave (a search no longer matches them) stay while they fade, then the boxes after them glide up.
  const list = useLeavingRows(listedFunds, (fund) => fund.isin);
  const leaving: ReadonlySet<string> = new Set(list.rows.filter((row) => row.leaving).map((row) => row.item.isin));
  // The card eases to its new height when boxes come or go, so what is below it follows instead of snapping.
  useHeightGlide(card, JSON.stringify([holdingsSort, query, list.rows.length, columns]));
  useRowGlide(card, GLIDING_ROWS, JSON.stringify([holdingsSort, query, list.version, columns]));
  return {
    fresh,
    funds: list.rows.map((row) => row.item),
    leaving,
  };
}
