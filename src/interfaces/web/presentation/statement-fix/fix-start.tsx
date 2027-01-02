import type { JSX } from "preact";
import { Button } from "../../shared/controls/actions/button";
import { LiveStatus } from "../../shared/controls/live-status";
import { ShowWhen } from "../../shared/ui/show-when";
import { LengthStages } from "../../shared/ui/words/length-stages";

/**
 * The one way into changing a saved statement, at the head of every card that lists saved statements or the funds of
 * one. It turns picking on and off. Its words have two lengths, and it never turns into an icon.
 *
 * @catalogue Actions
 * @instead a screen's own button, row or icon for correcting, replacing or deleting a saved statement
 */
export function FixButton(props: {
  readonly picking: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): JSX.Element {
  return (
    <Button class="fix-start" aria-pressed={props.picking} disabled={props.disabled} onClick={props.onClick}>
      {props.picking ? "Cancel" : <LengthStages words={["Edit statement", "Edit"]} />}
    </Button>
  );
}

const GUIDES = {
  statement: ["Pick a statement", "You can fix it, use a new file for it, or delete it."],
  fund: ["Pick a fund", "You can fix it, use a new file for the statement, or delete the statement."],
} as const;

/**
 * What to do while a statement, or a fund of the one shown, is being picked, above the list it is picked from.
 *
 * @catalogue Messages and status
 * @instead a screen's own words on picking what to edit
 */
export function FixGuide(props: {
  readonly picking: boolean;
  /** What the list holds; statements when left out. */
  readonly of?: keyof typeof GUIDES;
}): JSX.Element {
  const [ask, can] = GUIDES[props.of ?? "statement"];
  return (
    <ShowWhen value={props.picking}>
      {() => (
        <LiveStatus as="div">
          <div class="fix-guide">
            <strong>{ask}</strong>
            <span>{can}</span>
          </div>
        </LiveStatus>
      )}
    </ShowWhen>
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
