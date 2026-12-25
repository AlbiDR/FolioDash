import type { ComponentChildren, JSX } from "preact";

/** How deep a band lies: 0 is the head, with the card's name and its figure; each step below it is a tint bluer. */
export type StratumStep = 0 | 1 | 2 | 3 | 4;

/**
 * One band of the deep card (`<Card look="deep">`): one group of figures, a control or a row, as wide as the card and
 * with a lit line on top. A card starts with step 0 and goes down; it may leave a step out, so a kind of band keeps its
 * color whatever the card holds.
 *
 * @catalogue Layout and navigation
 * @instead a divider or a tinted box inside the deep card
 */
export function Stratum(props: {
  readonly step: StratumStep;
  /** `dl` for a band that is nothing but rows of labels and figures. */
  readonly as?: "div" | "dl";
  /** `text`: room above and below for words. `control`: the card's own inset all round, for a button. `row`: the band is
   * one row that opens or leads somewhere, so it adds nothing. Left out, rows bring their own height. */
  readonly holds?: "text" | "control" | "row";
  readonly class?: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  const Root = props.as ?? "div";
  return (
    <Root
      class={["stratum", props.holds === undefined ? "" : `stratum-${props.holds}`, props.class]
        .filter(Boolean)
        .join(" ")}
      data-step={props.step}
    >
      {props.children}
    </Root>
  );
}
