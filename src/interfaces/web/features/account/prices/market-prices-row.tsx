import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { PricePlace } from "../../../../../applications/prices/price-model";
import { Button } from "../../../shared/controls/actions/button";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ToolRow } from "../../../shared/controls/rows/tool-row";
import { StatusTag } from "../../../shared/controls/status-tag";
import { ShowWhen } from "../../../shared/ui/show-when";
import { Result } from "../sections/account-result";
import type { AccountShared } from "../use-account-controller";
import { KeySteps } from "./key-steps";
import { PriceReach } from "./price-reach";
import {
  describeLeftOut,
  describeNext,
  describeReach,
  describeRow,
  describeTrouble,
  describeUsed,
  describeWaiting,
  latestPrice,
  needsPerson,
} from "./prices-text";
import "./market-prices.css";

/** Prices are on: how far they reach, which funds are left out and why, and the way out. */
function PricesOn(p: {
  readonly shared: AccountShared;
  readonly place: Extract<PricePlace, { status: "on" }>;
  readonly onOtherKey: () => void;
}): JSX.Element {
  const { props, x } = p.shared;
  const { place } = p;
  const [asking, setAsking] = useState(false);
  const reach = describeReach(place);
  const trouble = describeTrouble(place.problem, latestPrice(place.funds) !== null);
  const waiting = place.filling === undefined ? describeWaiting(place.funds) : null;
  return (
    <div class="prices-on">
      {reach !== null && (
        <>
          <LiveStatus as="div" class="price-headline" quietAtFirst>
            <p>
              <span class="hint">{reach.small}</span> <strong>{reach.large}</strong>
            </p>
            {place.filling === undefined && <p class="price-used">{describeUsed(place.funds)}</p>}
          </LiveStatus>
          <PriceReach funds={place.funds} colors={props.fundColors} now={props.now} />
        </>
      )}
      <ShowWhen value={trouble}>
        {({ title, body, key }) => (
          <Notice
            tone="warning"
            title={title}
            action={
              <>
                <PendingButton
                  level="primary"
                  busy={x.pending === "prices"}
                  label="Try again"
                  busyLabel="Looking again…"
                  disabled={x.busy}
                  onClick={() => void x.lookForPrices()}
                />
                {key && (
                  <Button disabled={x.busy} onClick={p.onOtherKey}>
                    Use another key
                  </Button>
                )}
              </>
            }
          >
            <p>{body}</p>
          </Notice>
        )}
      </ShowWhen>
      {/* While nothing came back at all, no fund is at fault. */}
      <ShowWhen value={place.filling === undefined && reach !== null ? describeLeftOut(place.funds) : null}>
        {({ title, lines, ending }) => (
          <Notice tone="info" title={title}>
            {lines.length === 1 ? (
              <p>
                {lines[0]} {ending}
              </p>
            ) : (
              <>
                <p>{ending}</p>
                <IssueList items={lines} />
              </>
            )}
          </Notice>
        )}
      </ShowWhen>
      {waiting !== null && <p class="hint">{waiting}</p>}
      <ConfirmAction
        asking={asking}
        onAsk={setAsking}
        look="plain"
        level="quiet"
        class="prices-off"
        label="Turn off"
        name="Turn off market prices"
        question="Turn off market prices?"
        confirmLabel="Yes, turn them off"
        busyLabel="Removing your key…"
        keepLabel="Keep them on"
        disabled={x.busy || place.filling !== undefined}
        onConfirm={() => x.removePriceKey()}
        beside={<p class="hint">{describeNext(place)}</p>}
      >
        Your key is removed from your Google Drive. The prices you have are kept.
      </ConfirmAction>
    </div>
  );
}

/** Published prices for the days between the statements: how to turn them on, and how far they reach. */
export function MarketPricesRow(p: { readonly shared: AccountShared }): JSX.Element {
  const { state, actions, pending, busy, priceMessage, addPriceKey } = p.shared.x;
  const [another, setAnother] = useState(false);
  const usable = state.sheet === "ok";
  useEffect(() => {
    if (usable) void actions.checkPrices().catch(() => undefined);
  }, [usable, state.connection, state.workbook?.id]);
  const place = state.prices;
  // Once prices are on, the row itself says what is wrong, beside the ways on. The same is not said twice.
  const said = place?.status === "on" ? describeTrouble(place.problem, false)?.title : undefined;
  return (
    <ToolRow
      class="account-prices"
      name="Market prices"
      description={describeRow(place)}
      status={needsPerson(place) && <StatusTag tone="review">To do</StatusTag>}
    >
      {place === undefined ? (
        <p>FolioDash looks for your market prices once your Google Sheet is connected.</p>
      ) : place.status === "on" && !another ? (
        <PricesOn
          shared={p.shared}
          place={place}
          onOtherKey={() => {
            setAnother(true);
          }}
        />
      ) : (
        <KeySteps
          working={pending === "price-key"}
          disabled={busy || !usable}
          onKey={(key) => {
            void addPriceKey(key).then(() => {
              setAnother(false);
            });
          }}
        />
      )}
      <Result message={priceMessage?.title === said ? null : priceMessage} />
    </ToolRow>
  );
}
