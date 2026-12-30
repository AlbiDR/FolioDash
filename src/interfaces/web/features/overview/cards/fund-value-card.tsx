import type { JSX } from "preact";
import { shownIsin } from "../../../../../core/values/isin";
import { useRef, useState } from "preact/hooks";
import { StagedDate, dateStages } from "../../../presentation/figures/staged-date";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { TurningIcon } from "../../../shared/ui/drawings/turning-icon";
import type { OverviewFund } from "../model/overview-model";
import { fundInvested } from "../../../presentation/cards/fund-invested";
import { type FundColor, fundClass, fundStyle } from "../../../presentation/fund-color";
import { Percent, Signed } from "../../../presentation/figures/signed-figures";
import { ChangeFigures, FactRow, LedgerRow } from "../../../presentation/cards/value-ledger";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { MONTH_GAIN, MONTH_SO_FAR, TOTAL_GAIN } from "../../../presentation/figures/gain-names";
import { MissingValue } from "../../../presentation/missing-value";
import { ValueCard } from "./value-card";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Button } from "../../../shared/controls/actions/button";

/** A closed fund's Total gain says that the fund is closed. */
const CLOSED_FUND_GAIN = ["Total gain · closed", "Gain · closed"] as const;

/** The day the figures stand on, with "Market" when it is a published price's, as the chart names it. */
function Dated(props: { readonly date: IsoDate; readonly market: boolean }): JSX.Element {
  if (!props.market) return <StagedDate date={props.date} />;
  const [long, brief] = dateStages(props.date);
  return <LengthStages words={[`${long} · Market`, `${brief} · Market`]} />;
}

/**
 * The Fund value card on a fund's own page (portfolio-mobile-redesign.md, A fund's page): the same card as the
 * Portfolio value card, built on the same ledger, for one fund. Under the value it keeps Net invested, Gain, the month
 * on month change and the fund's share of the portfolio. Its ISIN names the fund rather than measuring it, so it is a
 * small line under the title with Copy beside it (owner, 2026-12-20), and the last band is the one row that opens how
 * the figures are measured. Every figure comes from the overview model;
 * nothing here calculates.
 */
export function FundValueCard(props: {
  readonly fund: OverviewFund;
  /** The day the figures stand on: the fund's newest published price, or the latest statement that holds it. */
  readonly lastDate: IsoDate | undefined;
  /** Whether the latest month is still running, as on the Portfolio value card. */
  readonly inProgress: boolean;
  /** The fund's color, as Holdings and the charts use it. */
  readonly color: FundColor | undefined;
}): JSX.Element {
  const { fund, lastDate, color } = props;
  const latest = fund.latest;
  const [copyFeedback, setCopyFeedback] = useState<{
    isin: string;
    message: string;
    ok: boolean;
  } | null>(null);
  const [copying, setCopying] = useState(false);
  const copyPending = useRef(false);
  async function copyIsin(isin: string): Promise<void> {
    if (copyPending.current) return;
    copyPending.current = true;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(isin);
      setCopyFeedback({ isin, message: "ISIN copied.", ok: true });
    } catch {
      setCopyFeedback({
        isin,
        message: `Could not copy. The ISIN is ${isin}.`,
        ok: false,
      });
    } finally {
      copyPending.current = false;
      setCopying(false);
    }
  }
  // A fund known only by its name has no ISIN to show or copy.
  const isin = shownIsin(fund.isin);
  const copied = copyFeedback?.isin === fund.isin && copyFeedback.ok;
  const label = copying ? "Copying ISIN" : copied ? "ISIN copied" : "Copy ISIN";
  // A fund that was sold out and bought again splits its Total gain in two, so the result of the sale is stated, not hidden.
  const splitGain = fund.status === "active" && latest !== null && latest.closedGain !== 0;
  return (
    <ValueCard
      headingId="fund-value-heading"
      title="Fund value"
      context={
        lastDate === undefined ? [] : [<Dated key="date" date={lastDate} market={fund.pricedOn !== undefined} />]
      }
      class="cell-4"
      identity={
        isin === null ? undefined : (
          <>
            {/* The whole ISIN is the Copy control (owner, 2026-12-20); a screen reader hears the ISIN, then the action. */}
            <span class="visually-hidden">ISIN {isin}</span>
            <Button
              level="bare"
              class="value-card-copy"
              aria-label={label}
              title={label}
              data-copied={copied}
              onClick={() => {
                void copyIsin(isin);
              }}
            >
              <span class="isin-code" aria-hidden="true">
                {isin}
              </span>
              <TurningIcon key={isin} size={16} icons={["copy", "check"]} shown={copied ? "check" : "copy"} />
            </Button>
          </>
        )
      }
      value={latest?.value ?? null}
      invested={fundInvested(fund.status === "closed", latest)}
      gain={{
        label: fund.status === "closed" ? CLOSED_FUND_GAIN : TOTAL_GAIN,
        cents: latest?.gain ?? null,
        ratio: latest?.gainPercent ?? null,
      }}
      gainParts={
        splitGain && (
          <>
            <LedgerRow label="Open gain" kind="part">
              <dd class="value-ledger-amount">
                <Signed cents={latest.openGain} />
              </dd>
            </LedgerRow>
            <LedgerRow label="Closed gain" kind="part">
              <dd class="value-ledger-amount">
                <Signed cents={latest.closedGain} />
              </dd>
            </LedgerRow>
          </>
        )
      }
      rows={
        <>
          <LedgerRow label={props.inProgress ? MONTH_SO_FAR : MONTH_GAIN} kind="month">
            <ChangeFigures cents={latest?.monthlyGain ?? null} ratio={latest?.monthlyGainPercent ?? null} />
          </LedgerRow>
          <FactRow label="Share of portfolio">
            {fund.status === "closed" ? (
              <MissingValue spoken="None, closed" />
            ) : (
              <>
                <span class={`holding-key ${fundClass(color)}`} style={fundStyle(color)} aria-hidden="true" />
                <Percent ratio={latest?.share ?? null} />
              </>
            )}
          </FactRow>
        </>
      }
      note={
        <LiveStatus class="copy-feedback">
          {/* Only a failure takes room: a copy is over within a frame, and the icon shows how it went. */}
          {copying ? (
            <span class="visually-hidden">Copying ISIN…</span>
          ) : (
            copyFeedback?.isin === fund.isin && (
              <span key={copyFeedback.message} class={copyFeedback.ok ? "visually-hidden" : "copy-result"}>
                {copyFeedback.message}
              </span>
            )
          )}
        </LiveStatus>
      }
    >
      <Stratum step={4} holds="row">
        <CardDialog
          class="value-card-method"
          summary="How it's measured"
          title={<LengthStages words={["Fund value: how it's measured", "How it's measured"]} />}
        >
          <p>
            {fund.status === "closed"
              ? "Total invested is all the money you paid into this fund. Gain % is measured against it."
              : "Net invested is cash in minus cash out. Gain % is measured against it."}
          </p>
          {splitGain && (
            <p>
              Closed gain is the result your last full sale fixed. Open gain is what the fund has earned since you
              bought it again. Together they make Total gain.
            </p>
          )}
        </CardDialog>
      </Stratum>
    </ValueCard>
  );
}
