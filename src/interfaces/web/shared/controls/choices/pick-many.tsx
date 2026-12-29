import type { ComponentChildren, JSX } from "preact";
import { CheckField } from "./check-field";
import "./pick-many.css";

/** One thing that can be picked. */
export interface Pick {
  readonly key: string;
  readonly picked: boolean;
  readonly onPick: (picked: boolean) => void;
  /** Its mark, such as the color of a fund. It says nothing the words do not. */
  readonly mark?: ComponentChildren;
  readonly words: ComponentChildren;
  /** A figure at the end of its row, seen only where every row is as wide as the track. */
  readonly figure?: ComponentChildren;
  /** Takes a row of its own, such as a last one that is of another kind. */
  readonly wide?: boolean;
}

/**
 * Several of many: the sunken track every choice of the app is made in, where each one that is picked rises, takes the
 * accent and shows a tick. Two stand side by side where both fit. Each is a CheckField, so its keys and its state are the
 * browser's own. The question stands above it, as a fieldset legend. `quiet` steps back while the answer above rules the
 * picks out; one can still be picked, which is an answer too.
 *
 * @catalogue Fields and choices
 * @instead a list of tick boxes
 */
export function PickMany(props: { readonly picks: readonly Pick[]; readonly quiet?: boolean }): JSX.Element {
  return (
    <div class="pick-many" data-quiet={props.quiet === true ? "" : undefined}>
      {props.picks.map((pick) => (
        <CheckField
          key={pick.key}
          class={pick.wide === true ? "pick pick-wide" : "pick"}
          checked={pick.picked}
          onCheck={pick.onPick}
        >
          <span class="pick-mark" aria-hidden="true">
            {pick.mark}
          </span>
          <span class="pick-words">{pick.words}</span>
          {pick.figure !== undefined && <span class="pick-figure">{pick.figure}</span>}
        </CheckField>
      ))}
    </div>
  );
}
