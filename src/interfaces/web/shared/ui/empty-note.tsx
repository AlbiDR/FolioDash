import type { ComponentChildren, JSX } from "preact";
import { Icon, type LargeIcon } from "./icons";

/**
 * What stands where a list or a chart would be when there is nothing in it: one sentence under the drawing of what is
 * missing. It only informs, so it is flat and holds no action. Where the sentence arrives while the person filters a
 * list and nothing else speaks, put it in a `LiveStatus as="div"`.
 *
 * @catalogue Messages and status
 * @instead a paragraph with the class `empty-note`
 */
export function EmptyNote(props: {
  /** What the place would hold: its list, its chart, or a search. Left out, the sentence stands alone. */
  readonly icon?: LargeIcon;
  readonly class?: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <div class={props.class === undefined ? "empty-note" : `empty-note ${props.class}`}>
      {props.icon !== undefined && <Icon name={props.icon} size={24} />}
      <p>{props.children}</p>
    </div>
  );
}
