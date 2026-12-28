import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { useMaskedAmountInput, usePrivacy } from "../../../presentation/privacy/privacy";
import { Field } from "../../../shared/controls/field";
import { LiveStatus } from "../../../shared/controls/live-status";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { ShareDoubt } from "../manual/held-fund";
import { AveragePaid } from "./average-paid";
import { isUnreadableFigure, plainDecimal } from "../../../presentation/figures/italian-decimal";
import { doubtWords, readable } from "./share-words";

/**
 * How many shares a person has, and under it what one cost on average, which is worked out wherever it can be. A count
 * that goes against what was said is questioned once the person has left the box, never while they type. The box is
 * masked like an amount.
 */
export function ShareCount(props: {
  readonly id: string;
  readonly label: string;
  /** The count of the last statement, where there is one. */
  readonly had: string | null;
  /** The count has to be given, because it is all there is to say. */
  readonly needed?: boolean;
  readonly shares: string;
  readonly cost: string;
  readonly average: string | null;
  /** The total paid stays the same, so the average is a new share of an old amount. */
  readonly spread?: boolean;
  /** Selling leaves the average as it was, so there is nothing to say of it. */
  readonly withAverage: boolean;
  readonly doubt: ShareDoubt | null;
  readonly errors: { readonly shares: string | undefined; readonly cost: string | undefined };
  readonly onChange: (patch: { readonly shares?: string; readonly cost?: string }) => void;
}): JSX.Element {
  const { id, had, doubt } = props;
  const hidden = usePrivacy();
  // The value of one share is never hidden, so a count left on screen beside it would tell the hidden amount.
  const masked = useMaskedAmountInput()(props.shares);
  const [typing, setTyping] = useState(false);
  const before = readable(had);
  const odd = typing ? null : doubt;
  const counted = plainDecimal(props.shares) !== null;
  // What an empty box costs is no longer worth saying once there is a count in it.
  const without = props.needed === true || counted ? "" : "Without it, this date has no price per share.";
  return (
    <div class="manual-shares">
      <Field
        id={`${id}-shares`}
        label={props.label}
        error={props.errors.shares}
        hint={
          // The question about an odd count says the one before by itself.
          odd !== null
            ? undefined
            : before === null
              ? "How many you have, for example 12,5. It adds the price per share."
              : `You had ${hidden ? MASK : before}. ${without}`.trim()
        }
        note={
          <ShowWhen value={odd}>
            {(found) => <LiveStatus class="field-doubt">{doubtWords(found, hidden)}</LiveStatus>}
          </ShowWhen>
        }
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            {...masked}
            onInput={(event) => {
              setTyping(true);
              props.onChange({ shares: event.currentTarget.value });
            }}
            onBlur={(event) => {
              setTyping(false);
              if (hidden) return;
              // The count as it was read, so a slip is seen at once.
              const typed = event.currentTarget.value;
              const read = readable(typed);
              if (read !== null && read !== typed) props.onChange({ shares: read });
            }}
          />
        )}
      </Field>
      <ShowWhen value={props.withAverage && counted && !isUnreadableFigure(props.shares) && doubt === null}>
        <AveragePaid
          id={`${id}-cost`}
          average={props.average}
          spread={props.spread === true}
          cost={props.cost}
          error={props.errors.cost}
          onCost={(cost) => {
            props.onChange({ cost });
          }}
        />
      </ShowWhen>
    </div>
  );
}
