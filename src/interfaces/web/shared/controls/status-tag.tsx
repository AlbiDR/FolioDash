import type { ComponentChildren, JSX } from "preact";

/**
 * What a state means, shown by the mark before its word: settled (`done`, a check), needs the person (`review`, a
 * triangle), nothing there yet (`open`, a ring), just typed (`new`, a full dot), or only information (`quiet`, a small
 * dot). The word always says the state too, so neither shape nor color is the only sign.
 */
export type StatusTone = "quiet" | "done" | "review" | "open" | "new";

/**
 * A state in a word, with its mark. One look for every status in the app; the color eases to a new tone.
 *
 * @catalogue Messages and status
 * @instead a status pill, badge or dot styled by hand
 */
export function StatusTag(props: {
  readonly tone?: StatusTone;
  readonly children: ComponentChildren;
  /** A screen's own name for this tag, for its layout. */
  readonly class?: string;
  readonly hidden?: boolean;
}): JSX.Element {
  return (
    <span
      class={props.class === undefined ? "status-tag" : `status-tag ${props.class}`}
      data-tone={props.tone ?? "quiet"}
      aria-hidden={props.hidden === true ? true : undefined}
    >
      {props.children}
    </span>
  );
}
