import type { JSX } from "preact";
import { Button } from "../../../shared/controls/actions/button";
import { Notice } from "../../../shared/controls/notice";
import { RowLink } from "../../../shared/controls/row-link";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import { ImportChoice } from "./import-choice";

/** The two ways to add a statement: a bank file, and typing it. */
export function ImportWays(props: {
  /** The button that chooses files, which a review further on shows as well. */
  readonly picker: JSX.Element;
  /** Without a spreadsheet nothing can be kept, which is said before anything is typed or chosen. */
  readonly connected: boolean;
  readonly disabled: boolean;
  /** A statement was typed before and is not saved yet. */
  readonly typed: boolean;
  /** Left out where only files are taken. */
  readonly onHand?: (() => void) | undefined;
}): JSX.Element {
  return (
    <div class="import-file">
      {!props.connected && (
        <Notice
          tone="info"
          role="static"
          title={<LengthStages words={["Connect your Google Sheet", "Connect your Sheet"]} />}
          action={<RowLink href="#connection">Open Your data</RowLink>}
        >
          <p>
            Statements are saved in a Google Sheet of your own. Until you connect it, nothing you add here is saved.
          </p>
        </Notice>
      )}
      <ImportChoice
        usual
        title="I have my bank's Excel file"
        words="The quickest way: the .xlsx file of your holdings from Fideuram fills in every value and share count. It is read in this browser and never uploaded. Only what you confirm is saved, to your own Google Sheet."
        wordsId="file-entry-privacy"
      >
        {props.picker}
      </ImportChoice>
      {props.onHand !== undefined && (
        <ImportChoice
          title="I want to type it myself"
          words={
            props.typed
              ? "You typed a statement that is not saved yet. It is still here."
              : "Good after adding or taking out money. You need each fund's value from your bank."
          }
        >
          <Button
            class="method-switch"
            disabled={props.disabled}
            aria-controls="manual-entry-panel"
            onClick={props.onHand}
          >
            {props.typed ? "Go on typing" : "Enter values"}
          </Button>
        </ImportChoice>
      )}
    </div>
  );
}
