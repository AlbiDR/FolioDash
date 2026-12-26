import type { ComponentChildren, JSX } from "preact";
import { useRef } from "preact/hooks";
import { useHeightGlide } from "../motion/height-glide";
import { Notice } from "./notice";

/**
 * The one banner above a page: the sample notice. It is a `Notice` laid out as one slim row: the sentence in secondary
 * text with its link in the text color, then the one action as a raised neutral button, then an optional caption link. When the row is too narrow the action
 * drops under the sentence; nothing is clipped. The caller keeps its own button so its handler, state and accessible
 * name stay where they are decided.
 *
 * @catalogue Messages and status
 * @instead a message above the page styled by hand
 */
export function Banner(props: {
  /** The notice's own class (`demo-notice`), kept for the screens and audits that find it. */
  readonly kind: string;
  /** The sentence. */
  readonly children: ComponentChildren;
  /** A problem to show under the sentence, such as a failed connection, in a `ShowWhen` of class `banner-problem`. */
  readonly problem?: ComponentChildren;
  /** Says the problem in words: the notice glides to its new height each time they change. */
  readonly problemWords?: string;
  /** The one action: a `Button`. */
  readonly action?: ComponentChildren;
  /** A caption-size link after the action (the privacy policy). */
  readonly after?: ComponentChildren;
  readonly busy?: boolean | undefined;
  /** Already on screen on the previous page: carries on without arriving again. */
  readonly continued?: boolean | undefined;
  /** Already there when the app opens: spoken only once its words change. */
  readonly quietAtFirst?: boolean;
}): JSX.Element {
  const box = useRef<HTMLElement | null>(null);
  // Where the problem sends the action to a row of its own, the notice opens as one (.banner-problem).
  useHeightGlide(box, props.problemWords ?? "", Infinity, ["--time-notice", "--ease-morph"]);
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
      <p
        class="banner-text"
        ref={(text) => {
          box.current = text?.parentElement ?? null;
        }}
      >
        {props.children}
      </p>
      {props.problem}
    </Notice>
  );
}
