import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { AmountField } from "../../../presentation/amount-field";
import { AnimatedFigure } from "../../../presentation/figures/animated-figure";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { useFocusAfterRender } from "../../../shared/hooks/use-focus-after-render";
import { Presence } from "../../../shared/ui/presence";

/**
 * What one share cost on average. Where it can be worked out it is shown and not asked, with a way to put it right: a bank
 * may count fees in another way. Where it cannot, it can be added and never has to be.
 */
export function AveragePaid(props: {
  readonly id: string;
  /** Worked out, as a person reads it. */
  readonly average: string | null;
  readonly spread: boolean;
  readonly cost: string;
  readonly error: string | undefined;
  readonly onCost: (cost: string) => void;
}): JSX.Element {
  const { id, average, cost } = props;
  const hidden = usePrivacy();
  const focusAfterRender = useFocusAfterRender();
  const [opened, setOpened] = useState(false);
  const open = opened || cost.trim() !== "";
  const figure = average === null ? null : <AnimatedFigure text={hidden ? MASK : `${average}€`} />;
  return (
    <div class="average-paid">
      <Presence show={!open}>
        <div class="average-paid-line">
          {figure !== null && (
            <p class="hint">
              {props.spread ? "Average paid becomes" : "Average paid is now"} {figure} a share, worked out for you.
              {props.spread && " What you paid in total stays the same."}
            </p>
          )}
          <Button
            level="quiet"
            onClick={() => {
              setOpened(true);
              focusAfterRender(id);
            }}
          >
            {average === null ? "Add average paid" : "Correct it"}
          </Button>
        </div>
      </Presence>
      <Presence show={open}>
        <AmountField
          id={id}
          label="Average paid for one share"
          value={cost}
          placeholder={average ?? ""}
          hint={
            average === null
              ? "Optional. What one share cost you on average, for example 45,67."
              : "Copy it from your bank. Left empty, the worked out one is used."
          }
          error={props.error}
          onInput={props.onCost}
        />
      </Presence>
    </div>
  );
}
