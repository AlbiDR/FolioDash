import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import type { SessionState } from "../../../../applications/session/session-model";
import type { FundColor } from "../../presentation/fund-color";
import { Button } from "../../shared/controls/actions/button";
import { DetailDialog } from "../../shared/controls/dialog/detail-dialog";
import { Notice } from "../../shared/controls/notice";
import { DeferredView } from "../../shared/ui/deferred-view";
import { ShowWhen } from "../../shared/ui/show-when";
import { PricesPanel } from "../app-views";
import { browserPrivacyStorage } from "../app-model";
import { PRICES_HREF } from "../routes";
import { declineOffer, offerDeclined } from "./price-offer-answer";
import type { Session } from "../session/session";
import { useNow } from "../session/use-session";

/**
 * Offers market prices once, on the chart whose days they would fill, to a person who never had them. Saying no is final:
 * nothing is left behind here, and Your data keeps the way to turn them on. Someone who turned them off is not asked.
 */
export function PriceOffer(props: {
  readonly data: SessionState;
  readonly session: Session;
  /** The made-up account, or null for the person's own data. */
  readonly demoId: string | null;
  readonly fundColors: ReadonlyMap<string, FundColor>;
  readonly onSee: () => void;
}): JSX.Element {
  const { data, session, demoId } = props;
  const store = demoId === null ? browserPrivacyStorage : (): Storage => window.sessionStorage;
  const about = demoId ?? "own";
  const [declined, setDeclined] = useState(() => offerDeclined(store, about));
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const now = useNow(60_000);
  const usable = data.mode === "online" && data.sheet === "ok";
  const asked = usable && !declined && data.prices?.status === "off" && !data.prices.kept;
  /** The offer has left, and its buttons with it: a keyboard goes on from the chart it stood on. */
  const focusChart = (): void => {
    place.current?.closest("figure")?.focus({ preventScroll: true });
  };
  return (
    <div ref={place} class="price-offer">
      <ShowWhen value={asked}>
        <Notice
          tone="info"
          role="region"
          title="See every day in between"
          action={
            <>
              <Button
                level="primary"
                onClick={() => {
                  setOpened(true);
                  setOpen(true);
                }}
              >
                Add real prices
              </Button>
              <Button
                level="quiet"
                onClick={() => {
                  declineOffer(store, about);
                  setDeclined(true);
                  focusChart();
                }}
              >
                No thanks
              </Button>
            </>
          }
        >
          <p>The days between your statements are estimated. Real published prices can fill them, for free.</p>
          <p>
            You can also do this later, in <a href={PRICES_HREF}>Your data</a>.
          </p>
        </Notice>
      </ShowWhen>
      <DetailDialog
        id="price-offer-panel"
        class="account-prices"
        open={open}
        opener={() => place.current?.querySelector<HTMLElement>("button.primary") ?? null}
        title="Market prices"
        onClose={() => {
          setOpen(false);
          // The prices came, so the button that opened the panel has left with the offer.
          if (!asked) focusChart();
        }}
      >
        {opened && (
          <DeferredView>
            <PricesPanel
              place={data.prices}
              usable={usable}
              fundColors={props.fundColors}
              now={now}
              actions={{
                addPriceKey: (key) => session.addPriceKey(key),
                checkPrices: () => session.checkPrices(),
                removePriceKey: () => session.removePriceKey(),
              }}
              onSee={props.onSee}
            />
          </DeferredView>
        )}
      </DetailDialog>
    </div>
  );
}
