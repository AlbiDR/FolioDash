import type { JSX } from "preact";
import { Icon } from "../../ui/icons";

/**
 * The mark of an action in progress: a ring that turns, and a tick once the action is known to have succeeded.
 *
 * `done` is a claim, so only a confirmed success may set it. An action that failed, was refused or has no known outcome
 * takes the mark away instead (UXC-10). The drawing is the design's own (`busy` in design/system/icons.mjs), as lines,
 * because the ring closes and the tick is drawn; shared/ui/motion/work.css moves it.
 *
 * @catalogue Motion
 * @instead a spinner made by hand
 */
export function WorkMark(props: { readonly done: boolean }): JSX.Element {
  const circle = "M10 2.75 a7.25 7.25 0 1 1 0 14.5 a7.25 7.25 0 1 1 0 -14.5";
  return (
    <span class="work-mark" data-done={props.done} aria-hidden="true">
      <svg
        class="work-ring"
        viewBox="0 0 20 20"
        width={20}
        height={20}
        fill="none"
        stroke="currentColor"
        stroke-width={2.5}
      >
        <path class="work-track" d={circle} />
        <path class="work-arc" d={circle} pathLength={360} />
      </svg>
      {props.done && <Icon name="check" size={20} />}
    </span>
  );
}
