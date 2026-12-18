import type { ComponentChildren } from "preact";

/**
 * The secondary "more" disclosure: a native `<details>` whose summary may carry a one-line description. The markup and
 * classes are the ones every screen wrote by hand before, so its styling, motion and interaction states are unchanged.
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
      <details class={props.class} open={props.open}>
        <summary>
          {props.summary}
          {props.description === undefined ? null : <span class="disclosure-description">{props.description}</span>}
        </summary>
        {props.children}
      </details>
    </div>
  );
}

/**
 * A disclosure inside content: a plain native `<details>` that opens one item in a list in place (an earlier version, a
 * day's fund changes, the readings a sheet was checked with). It takes the shared disclosure behaviour and motion with no
 * card or "more" frame of its own; its list places it.
 *
 * @catalogue Layout and navigation
 * @instead a bare `<details>` inside content
 */
export function InlineDisclosure(props: {
  readonly summary: ComponentChildren;
  /** An extra class on the `<details>` element. */
  readonly class?: string;
  readonly children: ComponentChildren;
}) {
  return (
    <details class={props.class}>
      <summary>{props.summary}</summary>
      {props.children}
    </details>
  );
}
