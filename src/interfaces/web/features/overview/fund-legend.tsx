import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { useColumnCount } from "../../shared/motion/column-count";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { Amount } from "../../presentation/privacy/privacy";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { fundClass, fundStyle } from "../../presentation/fund-color";
import { fundColors } from "./model/fund-colors";
import type { OverviewFund } from "./model/overview-model";

/**
 * The key to "Value of each fund" (portfolio-mobile-redesign.md, Value of each fund): as many columns as the card holds, and per held fund the
 * nickname, a dotted key beside what was put in, and a solid key beside what it is worth now. It reads "put in this,
 * now worth that" and always shows the latest statement; the chart's values card shows the point being read. It is not
 * interactive: the buttons that highlight one line are in the chart's own "Chart lines", and highlighting one steps
 * the other funds back here too.
 */
export function FundLegend(props: {
  readonly funds: readonly OverviewFund[];
  /** The line highlighted in the chart (a fund's ISIN, or its net-invested companion), if any. */
  readonly highlight: string | null;
}): JSX.Element | null {
  const colors = fundColors(props.funds);
  const held = props.funds.filter((fund) => fund.status === "active" && fund.latest !== null);
  // The card's width decides the columns. When it changes them (the sidebar sliding, a resize) the funds glide to their
  // new places. The legend's height is not eased here: the chart beside it shares the card's spare height with the legend
  // (`data-spread-rows`, use-chart-size.ts), so that one glide moves the legend and the plot together, and a second one
  // on the legend alone made the two fight over the same height.
  const list = useRef<HTMLUListElement>(null);
  const columns = useColumnCount(list);
  // The first count (from zero, after the page's first layout) is not a change of columns: the key was already in place,
  // and easing it from its unmeasured height grew it, and the chart below it, while the page was appearing.
  const firstCount = useRef(0);
  if (firstCount.current === 0) firstCount.current = columns;
  const columnsKey = columns === firstCount.current ? "first" : String(columns);
  useRowGlide(list, ":scope > li", columnsKey);
  if (held.length === 0) return null;
  return (
    <ul class="fund-legend" ref={list} data-spread-rows="grid" data-spread-cap="1.15">
      {held.map((fund, index) => (
        <li
          key={fund.isin}
          class={`${fundClass(colors.get(fund.isin))} ${chartArrivalClass("rise")}`}
          style={{ ...fundStyle(colors.get(fund.isin)), ...chartArrivalOrder(index) }}
          data-dim={props.highlight !== null && props.highlight !== fund.isin ? "" : undefined}
        >
          <span class="fund-legend-name">{fund.name}</span>
          <span class="fund-legend-invested">
            <svg class="fund-legend-key dotted" viewBox="0 0 14 4" aria-hidden="true">
              <line x1="0" x2="14" y1="2" y2="2" />
            </svg>
            <span class="visually-hidden">Net invested </span>
            <Amount cents={fund.latest?.netInvested ?? null} />
          </span>
          <span class="fund-legend-value">
            <svg class="fund-legend-key" viewBox="0 0 14 4" aria-hidden="true">
              <line x1="0" x2="14" y1="2" y2="2" />
            </svg>
            <span class="visually-hidden">Value </span>
            <Amount cents={fund.latest?.value ?? null} />
          </span>
        </li>
      ))}
    </ul>
  );
}
