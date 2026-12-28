import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { Button } from "../../../shared/controls/actions/button";
import { FilePicker } from "../../../shared/controls/file-picker";

/** The two ways into the list, side by side and as often as needed: bank files and typing. */
export function AddMore(props: {
  /** Nothing is in the list yet, so these are the only thing to do. */
  readonly first: boolean;
  readonly disabled: boolean;
  /** Left out where no file can be read. */
  readonly onFiles?: ((files: readonly File[]) => void) | undefined;
  readonly onType?: (() => void) | undefined;
}): JSX.Element {
  const id = useId();
  return (
    <section class="history-add" aria-labelledby={id}>
      <h4 id={id}>{props.first ? "Two ways" : "Add more"}</h4>
      <div class="step-actions">
        {props.onFiles !== undefined && (
          <FilePicker
            id="history-more"
            look="button"
            level="secondary"
            kind="excel"
            label="Choose Excel files"
            multiple
            disabled={props.disabled}
            onChoose={props.onFiles}
          />
        )}
        {props.onType !== undefined && (
          <Button disabled={props.disabled} onClick={props.onType}>
            Type a month
          </Button>
        )}
      </div>
      <p class="hint">Nothing is saved until you check it at the end.</p>
    </section>
  );
}
