import type { JSX } from "preact";
import type { FundCoverage } from "../../../../../applications/prices/price-model";
import { DAY_MILLISECONDS, type IsoDate } from "../../../../../core/values/iso-date";
import { type FundColor, fundClass, fundStyle } from "../../../presentation/fund-color";
import { FillBar } from "../../../shared/controls/fill-bar";
import { longDay } from "./prices-text";

const YEAR = 365;

function describe({ first, last }: FundCoverage): string {
  return first === null || last === null ? "no prices" : `prices from ${longDay(first)} to ${longDay(last)}`;
}

/** The last year, fund by fund: each strip is as long as that fund's published prices reach. */
export function PriceReach(props: {
  readonly funds: readonly FundCoverage[];
  readonly colors: ReadonlyMap<string, FundColor> | undefined;
  readonly now: number;
}): JSX.Element {
  const today = Math.floor(props.now / DAY_MILLISECONDS);
  const share = (date: IsoDate): number => 1 + (Date.parse(date) / DAY_MILLISECONDS - today) / YEAR;
  const start = new Date((today - YEAR) * DAY_MILLISECONDS);
  return (
    <div class="price-reach">
      <ul>
        {props.funds.map((fund) => {
          const color = props.colors?.get(fund.id);
          const left = fund.state !== "used" && fund.state !== "waiting";
          return (
            <li key={fund.id}>
              <span>{fund.name}</span>
              <span class="visually-hidden">: {left ? "left out" : describe(fund)}</span>
              <FillBar
                look="strip"
                class={fundClass(color)}
                style={fundStyle(color)}
                from={fund.first === null ? 0 : share(fund.first)}
                // The prices of a fund that is left out are not used, so none are shown.
                to={fund.last === null || left ? 0 : share(fund.last)}
              />
            </li>
          );
        })}
      </ul>
      <p class="price-reach-time" aria-hidden="true">
        <span>{start.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}</span>
        <span>Today</span>
      </p>
    </div>
  );
}
