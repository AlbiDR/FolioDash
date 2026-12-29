import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { PricePlace } from "../../../../../applications/prices/price-model";
import type { FundColor } from "../../../presentation/fund-color";
import { Button } from "../../../shared/controls/actions/button";
import { usePanelClose } from "../../../shared/controls/dialog/panel-close";
import { usePendingAction } from "../../../shared/hooks/use-pending-action";
import { ShowWhen } from "../../../shared/ui/show-when";
import { UNCONFIRMED } from "../account-text";
import type { AccountActions } from "../account-types";
import type { Message } from "../connect-text";
import { MarketPrices } from "./market-prices";
import { KEY_NOT_REMOVED, describeAddKey, latestPrice } from "./prices-text";

/** Market prices in a panel above the chart whose days they fill, ending with the way back to that chart. */
export function PricesPanel(p: {
  readonly place: PricePlace | undefined;
  readonly usable: boolean;
  readonly fundColors: ReadonlyMap<string, FundColor>;
  readonly now: number;
  readonly actions: Pick<AccountActions, "addPriceKey" | "checkPrices" | "removePriceKey">;
  /** Shows the days that were filled. */
  readonly onSee: () => void;
}): JSX.Element {
  const { place, actions } = p;
  const closePanel = usePanelClose();
  const { busy, run } = usePendingAction();
  const [started, setStarted] = useState<"price-key" | "prices">("price-key");
  const [message, setMessage] = useState<Message | null>(null);
  const start = (kind: typeof started, act: () => Promise<Message | null>, lost: Message | null): Promise<void> =>
    run(async () => {
      setStarted(kind);
      setMessage(null);
      setMessage(await act().catch(() => lost));
    });
  const arrived = place?.status === "on" && place.filling === undefined && latestPrice(place.funds) !== null;
  return (
    <>
      <MarketPrices
        place={place ?? { status: "off", kept: false }}
        usable={p.usable}
        work={{
          pending: busy ? started : null,
          busy,
          message,
          fundColors: p.fundColors,
          now: p.now,
          onKey: (key) => start("price-key", async () => describeAddKey(await actions.addPriceKey(key)), UNCONFIRMED),
          onLook: () => start("prices", () => actions.checkPrices().then(() => null), null),
          onRemove: async () => {
            const removed = await actions.removePriceKey().catch(() => false);
            setMessage(removed ? null : KEY_NOT_REMOVED);
          },
        }}
      />
      <ShowWhen value={arrived}>
        <Button
          level="primary"
          class="prices-see"
          onClick={() => {
            closePanel(p.onSee);
          }}
        >
          See them on your chart
        </Button>
      </ShowWhen>
    </>
  );
}
