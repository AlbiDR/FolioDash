import type { ComponentProps, JSX } from "preact";
import type { EuroCents } from "../../../../core/values/money";
import { shownIsin } from "../../../../core/values/isin";
import { Icon } from "../../shared/ui/icons";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { type FundColor, fundClass, fundStyle } from "../fund-color";
import { MissingValue } from "../missing-value";
import { Amount } from "../privacy/privacy";
import { TOTAL_GAIN } from "../figures/gain-names";
import { Percent, Signed } from "../figures/signed-figures";
import { fundInvested } from "./fund-invested";
import "./fund-card.css";

/** What a page says of a fund in lines of its own, which open the card. */
export interface FundCardLines {
  /** The change the page is about, above the total gain. */
  readonly change?:
    { readonly words: StagedWords; readonly cents: EuroCents | null; readonly ratio: number | null } | undefined;
  /** The money the fund moved with it. It stands there at nothing too, quietly, so every card is as high. */
  readonly money: { readonly words: StagedWords; readonly cents: EuroCents | null };
  /** The longest words of these lines in any card of the list, so they all change length together. */
  readonly beside: readonly StagedWords[];
}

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
  /** Left out, the card is closed up: its total gain stands under its value. */
  readonly lines?: FundCardLines | undefined;
}

/**
 * One fund as a raised card in a list: its name and value, its ISIN and total gain, and under a hairline its net invested
 * (total invested once it is sold) and share, with the fund's color as a key. A page that has more to say of each fund
 * gives its own `lines`, and the card opens: they stand between the two, with the total gain among them. The whole card
 * is the link to the fund. It is the list's `li`, so what a list does to its rows (arrive, glide, leave) is passed to it.
 * While a fund is being picked, the card picks it and is no link.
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
  const { lines } = fund;
  const invested = fundInvested(closed, latest);
  const isin = shownIsin(fund.isin);
  const total = { cents: latest?.gain ?? null, ratio: latest?.gainPercent ?? null };
  return (
    <li
      {...attributes}
      class={["fund-card", fundClass(color), own].filter(Boolean).join(" ")}
      style={{ ...fundStyle(color), ...style }}
    >
      <a {...(pick === undefined && { href: `#fund/${fund.isin}` })} class="holding">
        <span class="holding-top">
          <span class="holding-row">
            <span class="holding-name">{fund.name}</span>
            <span class="holding-value">
              <span class="visually-hidden">Value </span>
              <Amount cents={latest?.value ?? null} />
            </span>
          </span>
          {fund.fullName !== fund.name && <span class="holding-meta">{fund.fullName}</span>}
          <span class="holding-row">
            <span class="holding-meta holding-isin">
              {closed ? (
                <LengthStages words={isin === null ? "Closed" : [`Closed · ${isin}`, "Closed"]} />
              ) : (
                <span class="holding-isin-alone">{isin}</span>
              )}
            </span>
            {lines === undefined && (
              <span class="holding-gain">
                <span class="visually-hidden">Total gain </span>
                <GainPair {...total} />
              </span>
            )}
          </span>
        </span>
        {lines !== undefined && (
          <span class="fund-lines">
            {lines.change !== undefined && (
              <span class="fund-line" data-lead="">
                <LineName words={lines.change.words} beside={lines.beside} />
                <GainPair cents={lines.change.cents} ratio={lines.change.ratio} />
              </span>
            )}
            <span class="fund-line" data-lead={lines.change === undefined ? "" : undefined}>
              <LineName words={TOTAL_GAIN} beside={lines.beside} />
              <GainPair {...total} />
            </span>
            <span class="fund-line" data-money="" data-none={lines.money.cents === 0 ? "" : undefined}>
              <LineName words={lines.money.words} beside={lines.beside} />
              <Amount cents={lines.money.cents} />
            </span>
          </span>
        )}
        <span class="holding-detail">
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

/** A gain is always its amount and its percentage. */
function GainPair(props: { readonly cents: EuroCents | null; readonly ratio: number | null }): JSX.Element {
  return (
    <>
      <Signed cents={props.cents} /> <Percent ratio={props.ratio} signed />
    </>
  );
}

function LineName(props: { readonly words: StagedWords; readonly beside: readonly StagedWords[] }): JSX.Element {
  return (
    <span class="holding-label">
      <LengthStages words={props.words} beside={props.beside} />
    </span>
  );
}
