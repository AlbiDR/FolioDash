import type { ComponentChildren, JSX } from "preact";
import { unfolding } from "./disclosure";

/**
 * The collapsible row at the end of every card.
 *
 * The one collapsible row every card ends with (portfolio-mobile-redesign.md, Rules shared by every card): a raised row
 * as wide as the card, with a chevron on the right edge that turns up while it is open. The row itself grows: its content
 * stands inside the same surface (app/styles/rows.css).
 *
 * Every such row is this component, so they share one look, one motion and one way of closing. It stays a native
 * `<details>`: the content keeps native find-in-page, focus and accessibility semantics and needs no open state of its
 * own. Its content box opens and closes on the morph role and contains its children's margins (layers.css), and a
 * click on an open summary lets the content shrink before the disclosure closes (use-disclosure-close.ts).
 *
 * Library search, 2026-12-13 (component-sources.md): Astryx Collapsible (a button and region whose closed content is
 * `display: none`, with no height motion of its own) and the Transitions accordion (a button over a `grid-template-rows`
 * 0fr to 1fr transition, 250 ms on the settle curve) were considered. Neither is ported: both replace the native
 * disclosure with a button and script state, and FolioDash's disclosures already animate both ways natively.
 *
 * @catalogue Layout and navigation
 * @instead a card's own show-more row
 */
export function CardDisclosure(props: {
  readonly summary: ComponentChildren;
  /** Classes that name this row for its own card's layout (for example `chart-table`). */
  readonly class?: string;
  /** Lets a page link or scroll to this row (the Expenses page navigation does). */
  readonly id?: string;
  /** Starts open, for the one row a card is mainly about; the person can still close it. */
  readonly startOpen?: boolean;
  /**
   * Called as the row is about to open (a press on it, Enter or Space on its summary) and when it opens by any other
   * means, so content that is costly to build can be built only for a row somebody opens. A press comes before the
   * click that opens the row, so the content is there when the row starts to grow.
   */
  readonly onOpening?: () => void;
  readonly children: ComponentChildren;
}): JSX.Element {
  const opening = props.onOpening;
  return (
    <details
      id={props.id}
      open={props.startOpen === true ? true : undefined}
      tabIndex={props.id === undefined ? undefined : -1}
      class={unfolding(props.class === undefined ? "card-disclosure" : `card-disclosure ${props.class}`)}
      {...(opening === undefined
        ? {}
        : {
            onPointerDown: opening,
            onKeyDown: (event: KeyboardEvent) => {
              if (event.key === "Enter" || event.key === " ") opening();
            },
            onToggle: (event: Event) => {
              if ((event.currentTarget as HTMLDetailsElement).open) opening();
            },
          })}
    >
      <summary>{props.summary}</summary>
      {props.children}
    </details>
  );
}
