import type { JSX } from "preact";
import { AnimatedFigure } from "../../../presentation/animated-figure";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { RevealGate } from "../../../presentation/privacy/reveal-gate";
import { Button } from "../../../shared/controls/actions/button";

/**
 * A figure a person may want in the field above it, and the one press that types it: the shares of the last statement, or
 * what a fund is worth if its price stayed the same. It is never filled in by itself, because only the person knows.
 */
export function OfferedFigure(props: {
  /** The words around the figure. */
  readonly before?: string;
  readonly figure: string;
  readonly after?: string;
  /** What pressing it does, for someone who hears only the button. */
  readonly label: string;
  readonly onUse: () => void;
}): JSX.Element {
  const hidden = usePrivacy();
  return (
    <div class="offered-figure">
      <span class="hint">
        {props.before} <AnimatedFigure text={hidden ? MASK : props.figure} /> {props.after}
      </span>
      <RevealGate level="quiet" label="Show it">
        {(gated) => (
          <Button {...gated} level="quiet" aria-label={props.label} onClick={props.onUse}>
            Use it
          </Button>
        )}
      </RevealGate>
    </div>
  );
}
