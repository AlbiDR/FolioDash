import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { PricePlace } from "../../../../../applications/prices/price-model";
import type { FundColor } from "../../../presentation/fund-color";
import { Button } from "../../../shared/controls/actions/button";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { Message } from "../connect-text";
import { Result } from "../sections/account-result";
import { KeySteps } from "./key-steps";
import { PriceReach } from "./price-reach";
import {
  describeLeftOut,
  describeNext,
  describeReach,
  describeTrouble,
  describeUsed,
  describeWaiting,
  latestPrice,
} from "./prices-text";
import "./market-prices.css";

/** What Market prices needs from the place that shows it: what runs, what it answered, and what each press does. */
export interface PriceWork {
  readonly pending: "price-key" | "prices" | null;
  readonly busy: boolean;
  readonly message: Message | null;
  readonly fundColors: ReadonlyMap<string, FundColor> | undefined;
  readonly now: number;
  readonly onKey: (key: string) => Promise<void>;
  readonly onLook: () => Promise<void>;
  readonly onRemove: () => Promise<void>;
}

/** Prices are on: how far they reach, which funds are left out and why, and the way out. */
function PricesOn(p: {
  readonly work: PriceWork;
  readonly place: Extract<PricePlace, { status: "on" }>;
  readonly onOtherKey: () => void;
}): JSX.Element {
  const { place, work } = p;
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
          <PriceReach funds={place.funds} colors={work.fundColors} now={work.now} />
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
                  busy={work.pending === "prices"}
                  label="Try again"
                  busyLabel="Looking again…"
                  disabled={work.busy}
                  onClick={() => void work.onLook()}
                />
                {key && (
                  <Button disabled={work.busy} onClick={p.onOtherKey}>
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
        disabled={work.busy || place.filling !== undefined}
        onConfirm={() => work.onRemove()}
        beside={<p class="hint">{describeNext(place)}</p>}
      >
        Your key is removed from your Google Drive. The prices you have are kept, and your figures go back to your last
        statement.
      </ConfirmAction>
    </div>
  );
}

/** Market prices, from the free key to how far they reach. Your data and the offer on the Portfolio both show this. */
export function MarketPrices(p: {
  readonly place: PricePlace;
  /** The spreadsheet is there and checked, so a key can be kept. */
  readonly usable: boolean;
  /** Says all there is to know before deciding, on Your data. */
  readonly explained?: boolean;
  readonly work: PriceWork;
}): JSX.Element {
  const { place, work } = p;
  const [another, setAnother] = useState(false);
  // Once prices are on, what is wrong is said beside the ways on. The same is not said twice.
  const said = place.status === "on" ? describeTrouble(place.problem, false)?.title : undefined;
  return (
    <>
      {place.status === "on" && !another ? (
        <PricesOn
          work={work}
          place={place}
          onOtherKey={() => {
            setAnother(true);
          }}
        />
      ) : (
        <KeySteps
          explained={p.explained === true}
          working={work.pending === "price-key"}
          disabled={work.busy || !p.usable}
          onKey={(key) => {
            void work.onKey(key).then(() => {
              setAnother(false);
            });
          }}
        />
      )}
      <Result message={work.message?.title === said ? null : work.message} />
    </>
  );
}
