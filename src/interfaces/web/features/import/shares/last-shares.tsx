import type { JSX } from "preact";
import { AnimatedFigure } from "../../../presentation/animated-figure";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { RevealGate } from "../../../presentation/privacy/reveal-gate";
import { Button } from "../../../shared/controls/actions/button";

/**
 * How many shares the last statement lists, and the one press that types them. Shown where money moved, so the count has
 * probably changed: it is never filled in by itself there, though a cash distribution leaves it as it was.
 */
export function LastShares(props: {
  readonly fund: string;
  readonly shares: string;
  readonly onUse: () => void;
}): JSX.Element {
  const hidden = usePrivacy();
  return (
    <div class="last-shares">
      <span class="hint">
        Last statement: <AnimatedFigure text={hidden ? MASK : props.shares} />
      </span>
      <RevealGate level="quiet" label="Show it">
        {(gated) => (
          <Button
            {...gated}
            level="quiet"
            aria-label={`Use it: the shares of ${props.fund} on the last statement`}
            onClick={props.onUse}
          >
            Use it
          </Button>
        )}
      </RevealGate>
    </div>
  );
}
