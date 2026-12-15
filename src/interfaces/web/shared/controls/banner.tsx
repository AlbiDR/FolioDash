import type { ComponentChildren, JSX } from "preact";

/**
 * The one banner above a page: the sample notice and both update notices draw through it, so they share one anatomy and
 * one look. It is a member of the notice family (`.notice`, with its tone icon) in a slim single row: the sentence in
 * secondary text with its link in the text colour, then the one action as a quiet squircle button, then an optional
 * caption link. When the row is too narrow the action drops under the sentence; nothing is clipped. The caller keeps its
 * own button so its handler, state and accessible name stay where they are decided.
 */
export function Banner(props: {
  /** The notice's own class (`demo-notice`, `app-update`), kept for the screens and audits that find it. */
  readonly kind: string;
  /** The sentence. */
  readonly children: ComponentChildren;
  /** A problem to show under the sentence, such as a failed connection. */
  readonly problem?: ComponentChildren;
  /** The one action: a `<button>`. */
  readonly action?: ComponentChildren;
  /** A caption-size link after the action (the privacy policy). */
  readonly after?: ComponentChildren;
  readonly busy?: boolean | undefined;
  /** Already on screen on the previous page: carries on without arriving again. */
  readonly continued?: boolean | undefined;
}): JSX.Element {
  return (
    <div
      class={`notice banner ${props.kind}${props.continued === true ? " notice-continued" : ""}`}
      role="status"
      data-busy={props.busy === true ? true : undefined}
    >
      <p class="banner-text">{props.children}</p>
      {props.problem}
      {props.action}
      {props.after}
    </div>
  );
}
