import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type { OverviewFund } from "./model/overview-model";
import type { FundColor } from "../../presentation/fund-color";
import { FundCard } from "../../presentation/cards/fund-card";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";

/**
 * The funds as raised cards (FundCard), in as many columns as the card they lie on holds. It says which of them arrive,
 * stay or leave, and which one is pointed at; the cards draw themselves.
 */
export function HoldingsList(props: {
  readonly funds: readonly OverviewFund[];
  /** Each fund's color by ISIN (model/fund-colors.ts), for the Share key. */
  readonly colors: ReadonlyMap<string, FundColor>;
  /** Funds that were not listed before this render: only they fade in, so a search never re-fades the rows that stay. */
  readonly fresh: ReadonlySet<string>;
  /** Funds that have just left the list: they stay while they fade out. */
  readonly leaving: ReadonlySet<string>;
  /** Told which fund is pointed at or focused (null when none), so the share bar can set it apart. */
  readonly onPoint: (isin: string | null) => void;
  /** The cards arrive with the one they lie on instead of each rising in turn: a card holding many keeps its arrival to one motion. */
  readonly still?: boolean;
}): JSX.Element {
  // Only the funds the card opened with rise in turn. One that leaves only fades, and one a search brings back only fades
  // in: it never waits for its turn in an arrival that is long over.
  const opened = useRef<Set<string> | null>(null);
  opened.current ??= new Set(props.still === true ? [] : props.funds.map((fund) => fund.isin));
  const rising = opened.current;
  for (const isin of [...props.leaving, ...props.fresh]) rising.delete(isin);
  return (
    <ul class="holdings-list">
      {props.funds.map((fund, index) => (
        <FundCard
          key={fund.isin}
          fund={fund}
          color={props.colors.get(fund.isin)}
          class={[
            rising.has(fund.isin) ? chartArrivalClass("rise") : "",
            props.leaving.has(fund.isin) ? "row-leaving" : props.fresh.has(fund.isin) ? "holding-new" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={rising.has(fund.isin) ? chartArrivalOrder(index) : undefined}
          inert={props.leaving.has(fund.isin)}
          aria-hidden={props.leaving.has(fund.isin) ? true : undefined}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") props.onPoint(fund.isin);
          }}
          onPointerLeave={() => {
            props.onPoint(null);
          }}
          onFocusIn={() => {
            props.onPoint(fund.isin);
          }}
          onFocusOut={() => {
            props.onPoint(null);
          }}
        />
      ))}
    </ul>
  );
}
