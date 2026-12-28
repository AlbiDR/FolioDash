import type { JSX } from "preact";
import { Button } from "../../../shared/controls/actions/button";
import { Notice } from "../../../shared/controls/notice";
import { RowLink } from "../../../shared/controls/row-link";
import { ImportChoice } from "./import-choice";

/** The two ways to add a statement: a bank file, and typing it. */
export function ImportWays(props: {
  /** The button that chooses files, which a review further on shows as well. */
  readonly picker: JSX.Element;
  /** Without a spreadsheet nothing can be kept, which is said before anything is typed or chosen. */
  readonly connected: boolean;
  readonly disabled: boolean;
  /** Left out where only files are taken. */
  readonly onHand?: (() => void) | undefined;
}): JSX.Element {
  return (
    <div class="import-file">
      {!props.connected && (
        <Notice
          tone="info"
          role="static"
          title="Connect your Google Sheet first"
          action={<RowLink href="#connection">Connect it in Your data</RowLink>}
        >
          <p>
            Statements are saved in a Google Sheet of your own. Without it, what you add stays in this browser tab and
            is lost when the tab closes.
          </p>
        </Notice>
      )}
      <ImportChoice
        usual
        title="I have my bank's Excel file"
        words="The quickest way: the .xlsx file of your holdings from Fideuram fills in every value and share count. It is read in this browser, never uploaded. Saving stores what you reviewed in your own Google Sheet."
        wordsId="file-entry-privacy"
      >
        {props.picker}
      </ImportChoice>
      {props.onHand !== undefined && (
        <ImportChoice
          title="I want to type it myself"
          words="Good after adding or taking out money. You need each fund's value from your bank."
        >
          <Button
            class="method-switch"
            disabled={props.disabled}
            aria-controls="manual-entry-panel"
            onClick={props.onHand}
          >
            Enter values
          </Button>
        </ImportChoice>
      )}
    </div>
  );
}
