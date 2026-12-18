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
