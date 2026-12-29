import type { ComponentProps, JSX } from "preact";
import type { EuroCents } from "../../../../core/values/money";
import { shownIsin } from "../../../../core/values/isin";
import { Icon } from "../../shared/ui/icons";
import { type FundColor, fundClass, fundStyle } from "../fund-color";
import { MissingValue } from "../missing-value";
import { Amount } from "../privacy/privacy";
import { Percent, Signed } from "../figures/signed-figures";
import { fundInvested } from "./fund-invested";
import "./fund-card.css";

/** A fund and its figures at one statement, as the card shows them. */
export interface FundCardFund {
  readonly isin: string;
  readonly name: string;
  /** The bank's own name, shown under the short one when the two differ. */
  readonly fullName: string;
  readonly status: "active" | "closed";
  readonly latest: {
    readonly value: EuroCents | null;
    readonly gain: EuroCents | null;
    readonly gainPercent: number | null;
    readonly netInvested: EuroCents | null;
    readonly totalInvested: EuroCents | null;
    readonly share: number | null;
  } | null;
}

/**
 * One fund as a raised card in a list: its name and ISIN, its value and return, and under a hairline its gain, net
 * invested (total invested once it is sold) and share, with the fund's color as a key. The whole card is the link to the fund. It is the list's `li`, so
 * what a list does to its rows (arrive, glide, leave) is passed to it. While a fund is being picked, the card picks it
 * and is no link.
 *
 * @catalogue Amounts and privacy
 * @instead a list item with a fund's name and figures laid out by hand
 */
export function FundCard({
  fund,
  color,
  class: own,
  style,
  pick,
  ...attributes
}: Omit<ComponentProps<"li">, "class" | "style"> & {
  readonly fund: FundCardFund;
  /** The fund's color on every screen (model/fund-colors.ts). */
  readonly color: FundColor | undefined;
  readonly class?: string | undefined;
  readonly style?: Readonly<Record<string, string | number>> | undefined;
  /** The button that picks the fund, laid over the card while one is being picked. */
  readonly pick?: JSX.Element | undefined;
}): JSX.Element {
  const closed = fund.status === "closed";
  const { latest } = fund;
  const invested = fundInvested(closed, latest);
  return (
    <li
      {...attributes}
      class={["fund-card", fundClass(color), own].filter(Boolean).join(" ")}
      style={{ ...fundStyle(color), ...style }}
    >
      <a {...(pick === undefined && { href: `#fund/${fund.isin}` })} class="holding">
        <span class="holding-top">
          <span class="holding-id">
            <span class="holding-name">{fund.name}</span>
            {fund.fullName !== fund.name && <span class="holding-meta">{fund.fullName}</span>}
            <span class="holding-meta holding-isin">
              {[closed ? "Closed" : null, shownIsin(fund.isin)].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span class="holding-headline">
            <span class="holding-value">
              <span class="visually-hidden">Value </span>
              <Amount cents={latest?.value ?? null} />
            </span>
            <span class="holding-return">
              <span class="visually-hidden">Gain percent </span>
              <Percent ratio={latest?.gainPercent ?? null} signed />
            </span>
          </span>
        </span>
        <span class="holding-detail">
          <span class="holding-fact">
            <span class="holding-label">Gain</span>
            <Signed cents={latest?.gain ?? null} />
          </span>
          <span class="holding-fact">
            <span class="holding-label">{invested.label}</span>
            <Amount cents={invested.cents} />
          </span>
          <span class="holding-fact">
            <span class="holding-label">Share</span>
            {closed ? (
              <MissingValue spoken="None, closed" />
            ) : (
              <span class="holding-share">
                <span class="holding-key" aria-hidden="true" />
                <Percent ratio={latest?.share ?? null} />
              </span>
            )}
          </span>
          <Icon name="chevron" size={16} />
        </span>
      </a>
      {pick}
    </li>
  );
}
