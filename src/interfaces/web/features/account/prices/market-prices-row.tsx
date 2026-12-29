import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { ToolRow } from "../../../shared/controls/rows/tool-row";
import { glideTo } from "../../../shared/hooks/glide-to";
import { usePageSettled } from "../../../shared/motion/page/page-settled";
import { StatusTag } from "../../../shared/controls/status-tag";
import type { AccountShared } from "../use-account-controller";
import { MarketPrices } from "./market-prices";
import { describeRow, needsPerson } from "./prices-text";

/** Published prices for the days between the statements: how to turn them on, and how far they reach. */
export function MarketPricesRow(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, actions, pending } = x;
  const usable = state.sheet === "ok";
  useEffect(() => {
    if (usable) void actions.checkPrices().catch(() => undefined);
  }, [usable, state.connection, state.workbook?.id]);
  // A link that leads here arrives with the row open, and goes to it once the page has.
  const led = props.openPrices === true;
  const settled = usePageSettled();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const summary = led && settled ? row.current?.querySelector("summary") : null;
    if (summary == null) return;
    glideTo(summary);
    summary.focus({ preventScroll: true });
  }, [led, settled]);
  const place = state.prices;
  return (
    <div ref={row}>
      <ToolRow
        class="account-prices"
        name="Market prices"
        open={led}
        description={describeRow(place)}
        status={needsPerson(place) && <StatusTag tone="review">To do</StatusTag>}
      >
        {place === undefined ? (
          <p>FolioDash looks for your market prices once your Google Sheet is connected.</p>
        ) : (
          <MarketPrices
            place={place}
            usable={usable}
            explained
            work={{
              pending: pending === "price-key" || pending === "prices" ? pending : null,
              busy: x.busy,
              message: x.priceMessage,
              fundColors: props.fundColors,
              now: props.now,
              onKey: x.addPriceKey,
              onLook: x.lookForPrices,
              onRemove: x.removePriceKey,
            }}
          />
        )}
      </ToolRow>
    </div>
  );
}
