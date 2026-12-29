import type { JSX } from "preact";
import { Button } from "../../shared/controls/actions/button";
import { LiveStatus } from "../../shared/controls/live-status";
import { Icon } from "../../shared/ui/icons";
import { ShowWhen } from "../../shared/ui/show-when";

/**
 * The one way into fixing a statement, at the head of every card that shows saved statements. Where the card lists them
 * it turns picking on and off; where it shows one, it opens that one.
 *
 * @catalogue Actions
 * @instead a screen's own button, row or icon for correcting a saved statement
 */
export function FixButton(props: {
  /** Given where the card lists statements: whether one is being picked. */
  readonly picking?: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): JSX.Element {
  const { picking } = props;
  return (
    <Button
      class="fix-start"
      aria-pressed={picking}
      aria-haspopup={picking === undefined ? "dialog" : undefined}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {picking !== true && <Icon name="pencil" size={16} />}
      {picking === true ? "Cancel" : "Fix a mistake"}
    </Button>
  );
}

/**
 * What to do while a statement is being picked, above the list it is picked from.
 *
 * @catalogue Messages and status
 * @instead a screen's own words on picking a statement to fix
 */
export function FixGuide(props: { readonly picking: boolean }): JSX.Element {
  return (
    <ShowWhen value={props.picking}>
      {() => (
        <LiveStatus as="div">
          <div class="fix-guide">
            <strong>Pick the statement that is wrong</strong>
            <span>
              You can fix its date, its value, and the money you put in or took out. On your newest one you can also add
              or sell a fund.
            </span>
          </div>
        </LiveStatus>
      )}
    </ShowWhen>
  );
}

/** The pencil that grows in front of a date while it can be picked. */
export function FixPencil(props: { readonly shown: boolean }): JSX.Element {
  return (
    <span class="fix-pencil" data-shown={props.shown ? "" : undefined}>
      <Icon name="pencil" size={16} />
    </span>
  );
}

/** The whole row as one button, laid over what the row says. */
export function FixPick(props: { readonly label: string; readonly onPick: (row: HTMLElement) => void }): JSX.Element {
  return (
    <Button
      level="bare"
      class="fix-pick"
      aria-haspopup="dialog"
      aria-label={props.label}
      onClick={(event) => {
        props.onPick(event.currentTarget);
      }}
    >
      {null}
    </Button>
  );
}
