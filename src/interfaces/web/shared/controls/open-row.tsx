import type { ComponentChildren, JSX } from "preact";
import { Icon } from "../ui/icons";
import { Button } from "./actions/button";

/**
 * The one row that opens something in place: a whole-width button holding the screen's own parts (a date, a state, a
 * figure), with a chevron at its end. It is the button sibling of RowLink, which leads somewhere else. The row owns its
 * look and its feedback once for every screen: a raised surface that rises under a pointer and sinks under a press, a ring
 * outside its edge on keyboard focus, and the chevron leaning toward what opens; the screen owns only its layout. A row that shows the open item is `pressed`.
 *
 * @catalogue Layout and navigation
 * @instead a button row with its own chevron
 */
export function OpenRow(props: {
  readonly onClick: () => void;
  readonly children: ComponentChildren;
  readonly class?: string;
  readonly disabled?: boolean;
  /** The row's item is the one open now. */
  readonly pressed?: boolean;
  /** The id of the part this row opens, when that part is on the same screen. */
  readonly controls?: string;
}): JSX.Element {
  return (
    <Button
      level="bare"
      class={props.class === undefined ? "open-row" : `open-row ${props.class}`}
      disabled={props.disabled}
      aria-pressed={props.pressed}
      aria-controls={props.controls}
      onClick={props.onClick}
    >
      {props.children}
      <Icon name="chevron" size={16} />
    </Button>
  );
}
