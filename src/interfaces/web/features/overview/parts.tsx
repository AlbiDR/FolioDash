import type { JSX } from "preact";
import type { EuroCents } from "../../../../core/values/money";
import { formatPercent } from "../../../../core/values/percent";
import { AnimatedFigure } from "../../presentation/animated-figure";
import { Amount } from "../../presentation/privacy/privacy";
import { toneOf } from "../../presentation/tone";

/** The gain or loss class for a figure, or none for zero and missing figures. */
export function tone(value: number | null): string {
  return toneOf(value) ?? "";
}

export function Signed(props: { readonly cents: EuroCents | null }): JSX.Element {
  return (
    <span class={tone(props.cents)}>
      <Amount cents={props.cents} signed />
    </span>
  );
}

/**
 * A signed amount with its percentage, always on one line: the pair keeps one form at every width, and its column
 * makes room for it instead of letting the percentage drop under the amount. Without a percentage to show, the
 * amount stands alone unless `missingRatio` asks for the dash.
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
      class={[chip ? "pill" : "", signed ? tone(props.ratio) : "", !chip && props.ratio === null ? "empty" : ""]
        .filter((name) => name !== "")
        .join(" ")}
    >
      <AnimatedFigure
        value={props.ratio}
        text={formatPercent(props.ratio, { signed })}
        format={signed ? formatSignedPercent : formatPercent}
      />
    </span>
  );
}

function formatSignedPercent(value: number): string {
  return formatPercent(value, { signed: true });
}
