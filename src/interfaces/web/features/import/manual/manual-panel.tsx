import type { ComponentProps, JSX } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { Button } from "../../../shared/controls/actions/button";
import { FilePicker } from "../../../shared/controls/file-picker";
import { ManualEntry, type ManualStage } from "./manual-entry";

/** A statement typed by hand, with the bank's own file on offer over its first step and the way back to every other way. */
export function ManualPanel(
  props: Omit<ComponentProps<typeof ManualEntry>, "file" | "onStage"> & {
    readonly onStage: (stage: ManualStage) => void;
    readonly locked: boolean;
    readonly onFiles: (files: readonly [File, ...File[]]) => void;
    /** Whether the panel is the one on screen. */
    readonly shown: boolean;
    /** Goes back to the ways of adding a statement. What was typed stays. */
    readonly onMethod: (method: "file") => void;
    /** Lends that way back to the title bar's arrow, or takes it back with null: a later step has its own way back. */
    readonly onBack?: ((back: (() => void) | null) => void) | undefined;
  },
): JSX.Element {
  const { locked, onFiles, shown, onMethod, onBack, onStage, ...entry } = props;
  const [stage, setStage] = useState<ManualStage>(1);
  const lent = shown && stage === 1 && !locked;
  useLayoutEffect(() => {
    if (!lent) return;
    onBack?.(() => {
      onMethod("file");
    });
    return () => onBack?.(null);
  }, [lent, onBack, onMethod]);
  return (
    <>
      <ManualEntry
        {...entry}
        onStage={(next) => {
          setStage(next);
          onStage(next);
        }}
        file={
          <FilePicker
            id="statement-file-instead"
            look="row"
            label="Choose Excel files"
            title={
              <>
                <span class="file-row-drop">Drop your</span>
                <span class="file-row-take">Your</span> bank's Excel file
                <span class="file-row-drop"> here</span>
              </>
            }
            words="Fills in every value"
            kind="excel"
            multiple
            disabled={locked}
            onChoose={onFiles}
          />
        }
      />
      {/* The first step has the file on top, and the last one asks one thing. */}
      {stage === 2 && (
        <Button
          level="quiet"
          class="method-switch"
          disabled={locked}
          aria-controls="file-entry-panel"
          onClick={() => {
            onMethod("file");
          }}
        >
          Use an Excel file instead
        </Button>
      )}
    </>
  );
}
