import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type { OverviewFund } from "./model/overview-model";
import type { FundColor } from "../../presentation/fund-color";
import { FundCard, type FundCardLines } from "../../presentation/cards/fund-card";
import { usePointing } from "../../shared/hooks/use-pointing";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";

/** A fund in a list, with the lines its page gives it. */
export type ListedFund = OverviewFund & { readonly lines?: FundCardLines | undefined };

/**
 * The funds as raised cards (FundCard), in as many columns as the card they lie on holds. It says which of them arrive,
 * stay or leave, and which one is pointed at; the cards draw themselves.
 */
export function HoldingsList(props: {
  readonly funds: readonly ListedFund[];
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
  /** Given while a fund is being picked: the button laid over each card, which then opens nothing else. */
  readonly pick?: ((fund: OverviewFund) => JSX.Element) | undefined;
}): JSX.Element {
  // Only the funds the card opened with rise, each in the turn it had then: a new order never sends one back to wait. One
  // that leaves only fades, and one a search brings back only fades in.
  const opened = useRef<Map<string, number> | null>(null);
  opened.current ??= new Map(props.still === true ? [] : props.funds.map((fund, turn) => [fund.isin, turn]));
  const turns = opened.current;
  for (const isin of [...props.leaving, ...props.fresh]) turns.delete(isin);
  const pointing = usePointing(props.onPoint);
  return (
    <ul
      class="holdings-list"
      onAnimationEnd={(event) => {
        // A card that has risen is no longer arriving. A new order takes cards out of the page and puts them back, and
        // Safari then played the rise of each again: the card was gone for as long as its turn took.
        const place = [...event.currentTarget.children].indexOf(event.target as Element);
        const fund = props.funds[place];
        if (fund !== undefined) turns.delete(fund.isin);
      }}
    >
      {props.funds.map((fund) => {
        const turn = turns.get(fund.isin);
        return (
          <FundCard
            key={fund.isin}
            data-fund={fund.isin}
            fund={fund}
            color={props.colors.get(fund.isin)}
            class={[
              turn !== undefined ? chartArrivalClass("rise") : "",
              props.leaving.has(fund.isin) ? "row-leaving" : props.fresh.has(fund.isin) ? "holding-new" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={turn === undefined ? undefined : chartArrivalOrder(turn)}
            inert={props.leaving.has(fund.isin)}
            aria-hidden={props.leaving.has(fund.isin) ? true : undefined}
            pick={props.pick?.(fund)}
            {...pointing(fund.isin)}
          />
        );
      })}
    </ul>
  );
}
