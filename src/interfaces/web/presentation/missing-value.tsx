import type { JSX } from "preact";

/** What a missing amount says to a screen reader, where the eye sees the dash. */
export const NO_AMOUNT = "No amount";
/** What a missing percentage says to a screen reader, where the eye sees the dash. */
export const NO_PERCENTAGE = "No percentage";

/**
 * A value that is not there: a dash to the eye and words to a screen reader, so it is never read out as a minus sign
 * beside signed figures, nor skipped as if the cell were empty. It is named the way a hidden amount is ("Amount
 * hidden"), as one picture with its own name. A missing amount or percentage needs none of this by hand: Amount and
 * Percent already draw it.
 *
 * @catalogue Amounts and privacy
 * @instead a `"-"` written in markup, or a dash hidden from screen readers with nothing said in its place
 */
export function MissingValue(props: {
  /** The words a screen reader says, such as "no return" or "Not yet". */
  readonly spoken: string;
  readonly class?: string;
}): JSX.Element {
  return (
    <span class={["missing-value", props.class].filter(Boolean).join(" ")} role="img" aria-label={props.spoken}>
      -
    </span>
  );
}
