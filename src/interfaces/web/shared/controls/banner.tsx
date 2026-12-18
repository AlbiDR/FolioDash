import type { ComponentChildren, JSX } from "preact";
import { Notice } from "./notice";

/**
 * The one banner above a page: the sample notice and both update notices draw through it, so they share one anatomy and
 * one look. It is a `Notice` laid out as one slim row: the sentence in secondary text with its link in the text colour,
 * then the one action as a quiet squircle button, then an optional caption link. When the row is too narrow the action
 * drops under the sentence; nothing is clipped. The caller keeps its own button so its handler, state and accessible
 * name stay where they are decided.
 *
 * @catalogue Messages and status
 * @instead a message above the page styled by hand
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
  /** Already there when the app opens: spoken only once its words change. */
  readonly quietAtFirst?: boolean;
}): JSX.Element {
  return (
    <Notice
      tone={props.busy === true ? "busy" : "info"}
      quietAtFirst={props.quietAtFirst === true || props.continued === true}
      class={`banner ${props.kind}${props.continued === true ? " notice-continued" : ""}`}
      action={
        <>
          {props.action}
          {props.after}
        </>
      }
    >
      <p class="banner-text">{props.children}</p>
      {props.problem}
    </Notice>
  );
}
