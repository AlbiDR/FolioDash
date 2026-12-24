import type { JSX } from "preact";
import { shownIsin } from "../../../../core/values/isin";
import type { OverviewFund } from "./model/overview-model";
import { Icon } from "../../shared/ui/icons";
import { Amount } from "../../presentation/privacy/privacy";
import { type FundColor, fundClass, fundStyle } from "../../presentation/fund-color";
import { Percent, Signed } from "./parts";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { MissingValue } from "../../presentation/missing-value";

/**
 * The phone's holdings: one rounded container per fund (portfolio-mobile-redesign.md, Holdings). A tinted top part
 * names the fund and gives its value over its gain percentage; the lower part reads Gain, Net invested and Share, with
 * the chevron at the right end. The figures and the keyed fund identity are the desktop table's.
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
  /** The boxes arrive with their card instead of each rising in turn: a card holding many keeps its arrival to one motion. */
  readonly still?: boolean;
}): JSX.Element {
  return (
    <ul class="holdings-list">
      {props.funds.map((fund, index) => (
        <li
          key={fund.isin}
          class={`${fundClass(props.colors.get(fund.isin))}${props.still === true ? "" : ` ${chartArrivalClass("rise")}`}${
            props.leaving.has(fund.isin) ? " row-leaving" : props.fresh.has(fund.isin) ? " holding-new" : ""
          }`}
          style={{
            ...fundStyle(props.colors.get(fund.isin)),
            ...(props.still === true ? {} : chartArrivalOrder(index)),
          }}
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
        >
          <a href={`#fund/${fund.isin}`} class="holding">
            <span class="holding-top">
              <span class="holding-id">
                <span class="holding-name">{fund.name}</span>
                {fund.fullName !== fund.name && <span class="holding-meta">{fund.fullName}</span>}
                <span class="holding-meta holding-isin">
                  {[fund.status === "closed" ? "Closed" : null, shownIsin(fund.isin)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span class="holding-headline">
                <span class="holding-value">
                  <span class="visually-hidden">Value </span>
                  <Amount cents={fund.latest?.value ?? null} />
                </span>
                <span>
                  <span class="visually-hidden">Gain percent </span>
                  <Percent ratio={fund.latest?.gainPercent ?? null} signed />
                </span>
              </span>
            </span>
            <span class="holding-detail">
              <span class="holding-fact">
                <span class="holding-label">Gain</span>
                <Signed cents={fund.latest?.gain ?? null} />
              </span>
              <span class="holding-fact">
                <span class="holding-label">Net invested</span>
                <Amount cents={fund.latest?.netInvested ?? null} />
              </span>
              <span class="holding-fact">
                <span class="holding-label">Share</span>
                {fund.status === "closed" ? (
                  <MissingValue spoken="None, closed" />
                ) : (
                  <span class="holding-share">
                    <span class="holding-key" aria-hidden="true" />
                    <Percent ratio={fund.latest?.share ?? null} />
                  </span>
                )}
              </span>
              <Icon name="chevron" size={16} />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
