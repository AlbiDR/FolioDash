import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { formatDateBrief, type IsoDate } from "../../../../../core/values/iso-date";
import { Amount } from "../../../presentation/privacy/privacy";
import { CardDisclosure } from "../../../shared/controls/card-disclosure";
import { Icon } from "../../../shared/ui/icons";
import type { OverviewFund } from "../model/overview-model";
import { Percent } from "../parts";
import { ChangeFigures, FactRow, LedgerRow } from "./value-ledger";
import { LiveStatus } from "../../../shared/controls/live-status";

/**
 * The Fund value card on a fund's own page (portfolio-mobile-redesign.md, A fund's page): the same card as the
 * Portfolio value card, built on the same ledger, for one fund. Under the value it keeps Net invested, Gain, the month
 * on month change, the fund's share of the portfolio and its ISIN, then the one action that belongs to it, Copy ISIN,
 * and the one collapsible row that explains how the figures are measured. Every figure comes from the overview model;
 * nothing here calculates.
 */
export function FundValueCard(props: {
  readonly fund: OverviewFund;
  /** The latest statement that holds this fund. */
  readonly lastDate: IsoDate | undefined;
  /** The fund's colour slot, as Holdings and the charts use it. */
  readonly slot: number;
}): JSX.Element {
  const { fund, lastDate, slot } = props;
  const latest = fund.latest;
  const [copyFeedback, setCopyFeedback] = useState<{ isin: string; message: string; ok: boolean } | null>(null);
  const [copying, setCopying] = useState(false);
  const copyPending = useRef(false);
  async function copyIsin(isin: string): Promise<void> {
    if (copyPending.current) return;
    copyPending.current = true;
    setCopying(true);
    setCopyFeedback(null);
    try {
      await navigator.clipboard.writeText(isin);
      setCopyFeedback({ isin, message: "ISIN copied.", ok: true });
    } catch {
      setCopyFeedback({ isin, message: "Could not copy. Select and copy the ISIN above.", ok: false });
    } finally {
      copyPending.current = false;
      setCopying(false);
    }
  }
  const copied = copyFeedback?.isin === fund.isin && copyFeedback.ok;
  const label = copying ? "Copying ISIN" : copied ? "ISIN copied" : "Copy ISIN";
  return (
    <div class="card hero value-card cell-4">
      <h2 id="fund-value-heading" class="value-card-title">
        Fund value
        {lastDate !== undefined && <span class="value-card-context">{` · ${formatDateBrief(lastDate)}`}</span>}
      </h2>
      <p class="hero-value">
        <Amount cents={latest?.value ?? null} />
      </p>
      <dl class="value-ledger hero-gain">
        <LedgerRow label="Net invested" kind="invested">
          <dd class="value-ledger-amount">
            <Amount cents={latest?.netInvested ?? null} />
          </dd>
        </LedgerRow>
        <LedgerRow label={fund.status === "closed" ? "Gain · closed" : "Gain"} kind="gain">
          <ChangeFigures cents={latest?.gain ?? null} ratio={latest?.gainPercent ?? null} />
        </LedgerRow>
        <LedgerRow label="Month on month" kind="month">
          <ChangeFigures cents={latest?.monthlyGain ?? null} ratio={latest?.monthlyGainPercent ?? null} />
        </LedgerRow>
        <FactRow label="Share of portfolio">
          <>
            <span class={`holding-key fund-${String(slot)}`} aria-hidden="true" />
            <Percent ratio={latest?.share ?? null} />
          </>
        </FactRow>
      </dl>
      <LiveStatus class="copy-feedback">
        {copying
          ? "Copying ISIN…"
          : copyFeedback?.isin === fund.isin && (
              <span key={copyFeedback.message} class={copyFeedback.ok ? "visually-hidden" : "copy-result"}>
                {copyFeedback.message}
              </span>
            )}
      </LiveStatus>
      <div class="value-card-foot">
        <div class="value-card-isin">
          <span class="value-card-isin-label">ISIN</span>
          <span class="isin-code">{fund.isin}</span>
          <button
            class="value-card-copy"
            type="button"
            aria-label={label}
            title={label}
            disabled={copying}
            onClick={() => {
              void copyIsin(fund.isin);
            }}
          >
            <Icon name={copied ? "check" : "copy"} size={18} />
          </button>
        </div>
        <CardDisclosure summary="How it's measured">
          <p>Net invested is cash in minus cash out. Gain % is measured against it.</p>
        </CardDisclosure>
      </div>
    </div>
  );
}
