import type { ComponentChildren, JSX } from "preact";

/** One way to begin a statement: what it is, what it needs, and its button. */
export function ImportChoice(props: {
  readonly title: string;
  readonly words: string;
  /** The id of the words, where the button's own description points to them. */
  readonly wordsId?: string;
  /** The usual way: its edge is the accent. */
  readonly usual?: boolean;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <div class="import-choice" data-usual={props.usual === true ? "true" : undefined}>
      <p class="import-choice-text">
        <strong>{props.title}</strong>
        <span id={props.wordsId}>{props.words}</span>
      </p>
      {props.children}
    </div>
  );
}
