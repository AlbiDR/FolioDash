import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { LiveStatus } from "../../../shared/controls/live-status";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ToolRow } from "../../../shared/controls/rows/tool-row";
import { SelectField } from "../../../shared/controls/select-field";
import { usePendingAction } from "../../../shared/hooks/use-pending-action";
import { ShowWhen } from "../../../shared/ui/show-when";

/** One way for the made-up account to start. */
export interface DemoStart {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
}

/**
 * Where demo mode starts: one choice of what the made-up account looks like, and one button. Leaving is in the top bar of
 * every screen, so it is not repeated here.
 */
export function DemoModeRow(props: {
  readonly starts: readonly DemoStart[];
  /** How the open demo started; `null` while demo mode is off. */
  readonly current: string | null;
  /** Says whether it opened. */
  readonly onStart: (id: string) => Promise<boolean>;
}): JSX.Element {
  const { starts, current, onStart } = props;
  const [chosen, setChosen] = useState(current ?? starts[0]?.id ?? "");
  const [failed, setFailed] = useState(false);
  const { busy, run } = usePendingAction();
  return (
    <ToolRow class="account-demo" name="Demo mode" description="Try everything on a made-up account">
      <p>
        {current === null
          ? "Your own data is put aside, untouched, until you leave."
          : "You are on a made-up Google account. Nothing you do here reaches your own data."}
      </p>
      <SelectField
        label="Start with"
        value={chosen}
        onChange={setChosen}
        disabled={busy}
        hint={starts.find((entry) => entry.id === chosen)?.hint}
      >
        {starts.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
      </SelectField>
      <PendingButton
        busy={busy}
        label={current === null ? "Start demo mode" : "Start again"}
        busyLabel="Preparing the demo…"
        onClick={() => {
          setFailed(false);
          void run(async () => {
            setFailed(!(await onStart(chosen)));
          });
        }}
      />
      <ShowWhen value={failed}>
        <LiveStatus class="field-error" urgent>
          The demo could not be loaded. Check your internet connection, then try again.
        </LiveStatus>
      </ShowWhen>
    </ToolRow>
  );
}
