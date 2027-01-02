import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { unfoldTo } from "../ui/use-unfold";

/** The class of every row that grows (app/styles/rows.css), with the ones a screen adds. */
export const unfolding = (own: string | undefined): string => (own === undefined ? "unfold-row" : `unfold-row ${own}`);

/**
 * The chevron of what unfolds in place: down, and up while it is open. Two bars turn through a flat line to the other side.
 * It follows the row that grows around it, or the `aria-expanded` of the button that holds it (app/styles/rows.css). What
 * opens another page or a panel has the right chevron instead.
 *
 * @catalogue Layout and navigation
 * @instead the right chevron turned a quarter, for something that unfolds here
 */
export function UnfoldChevron() {
  return <span class="unfold-chevron" aria-hidden="true" />;
}

/**
 * What is pressed on a row that grows: its label and the chevron, two bars that turn through a flat line to the other
 * side while the row opens (app/styles/rows.css). The two disclosures here and CardDisclosure are built on it.
 *
 * @catalogue Layout and navigation
 * @instead a `<summary>` with a chevron of its own
 */
export function UnfoldHead(props: { readonly children: ComponentChildren }) {
  return (
    <summary>
      {props.children}
      <UnfoldChevron />
    </summary>
  );
}

/**
 * The secondary "more" disclosure: a native `<details>` whose summary may carry a one-line description. It is the same
 * raised row as a card's (app/styles/rows.css), and the row itself grows around its content.
 *
 * @catalogue Layout and navigation
 * @instead a `<details>` styled by hand
 */
export function Disclosure(props: {
  readonly summary: ComponentChildren;
  readonly description?: ComponentChildren;
  readonly open?: boolean;
  /** Keeps the whole disclosure out of reach while a workflow holds the screen. */
  readonly inert?: boolean;
  /** An extra class on the `<details>` element. */
  readonly class?: string;
  readonly children: ComponentChildren;
}) {
  return (
    <div class="more" inert={props.inert}>
      <details class={unfolding(props.class)} open={props.open}>
        <UnfoldHead>
          {props.summary}
          {props.description === undefined ? null : <span class="disclosure-description">{props.description}</span>}
        </UnfoldHead>
        {props.children}
      </details>
    </div>
  );
}

/**
 * A disclosure inside content: a plain native `<details>` that opens one item in a list in place (an earlier version, a
 * day's fund changes, the readings a sheet was checked with). It is the same raised row that grows; its list places it.
 *
 * @catalogue Layout and navigation
 * @instead a bare `<details>` inside content
 */
export function InlineDisclosure(props: {
  readonly summary: ComponentChildren;
  /** Whether it starts open. It opens and closes again when this changes, and between changes it is the person's. */
  readonly open?: boolean;
  /** An extra class on the `<details>` element. */
  readonly class?: string | undefined;
  readonly children: ComponentChildren;
}) {
  const { open = false } = props;
  const row = useRef<HTMLDetailsElement>(null);
  // The element is told only how it starts; from then on the row itself is moved, so it never opens or shuts in one frame.
  const [first] = useState(open);
  const last = useRef(open);
  // Read while rendering: the row is still drawn with what it held.
  const drawn = last.current === open ? undefined : row.current?.getBoundingClientRect().height;
  useLayoutEffect(() => {
    if (last.current === open) return;
    last.current = open;
    if (row.current !== null) unfoldTo(row.current, open, drawn);
  });
  return (
    <details class={unfolding(props.class)} open={first} ref={row}>
      <UnfoldHead>{props.summary}</UnfoldHead>
      {props.children}
    </details>
  );
}
