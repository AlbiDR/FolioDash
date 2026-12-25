import type { JSX } from "preact";
import type { EuroCents } from "../../../core/values/money";
import { formatPercent } from "../../../core/values/percent";
import { AnimatedFigure } from "./animated-figure";
import { Amount } from "./privacy/privacy";
import { toneClass } from "./tone";
import { NO_PERCENTAGE } from "./missing-value";

/**
 * An amount with its sign, in the color of a gain or a loss.
 *
 * @catalogue Amounts and privacy
 * @instead an Amount in a hand-colored element
 */
export function Signed(props: { readonly cents: EuroCents | null }): JSX.Element {
  return (
    <span class={toneClass(props.cents)}>
      <Amount cents={props.cents} signed />
    </span>
  );
}

/**
 * A signed amount with its percentage, always on one line: the pair keeps one form at every width, and its column
 * makes room for it instead of letting the percentage drop under the amount. Without a percentage to show, the
 * amount stands alone unless `missingRatio` asks for the dash.
 *
 * @catalogue Amounts and privacy
 * @instead Signed and Percent side by side
 */
export function SignedPair(props: {
  readonly cents: EuroCents | null;
  readonly ratio: number | null;
  readonly missingRatio?: "dash" | "hide";
  /** A further class for the place that lays the pair out. */
  readonly class?: string;
}): JSX.Element {
  return (
    <span class={props.class === undefined ? "figure-pair" : `figure-pair ${props.class}`}>
      <Signed cents={props.cents} />
      {(props.ratio !== null || props.missingRatio !== "hide") && <Percent ratio={props.ratio} signed chip />}
    </span>
  );
}

/**
 * A percentage, as plain text or in a rounded `chip`. Percentages reveal no amount, so privacy mode leaves them visible.
 * A missing plain percentage is marked empty; a chip keeps its shape either way.
 *
 * @catalogue Amounts and privacy
 * @instead formatPercent in a colored element
 */
export function Percent(props: {
  readonly ratio: number | null;
  readonly signed?: boolean;
  readonly chip?: boolean;
}): JSX.Element {
  const signed = props.signed === true;
  const chip = props.chip === true;
  return (
    <span
      class={[chip ? "pill" : "", signed ? toneClass(props.ratio) : "", !chip && props.ratio === null ? "empty" : ""]
        .filter((name) => name !== "")
        .join(" ")}
    >
      <AnimatedFigure
        value={props.ratio}
        text={formatPercent(props.ratio, { signed })}
        format={signed ? formatSignedPercent : formatPercent}
        missing={NO_PERCENTAGE}
      />
    </span>
  );
}

function formatSignedPercent(value: number): string {
  return formatPercent(value, { signed: true });
}
