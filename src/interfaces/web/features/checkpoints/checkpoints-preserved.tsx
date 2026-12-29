import type { JSX } from "preact";
import { Field } from "../../shared/controls/field";
import { useState } from "preact/hooks";
import type { Checkpoint, CheckpointCommand } from "../../../../core/portfolio/checkpoints";
import { StagedDate } from "../../presentation/figures/staged-date";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Amount, usePrivacy } from "../../presentation/privacy/privacy";
import { saveText } from "../../presentation/save-text";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { EmptyNote } from "../../shared/ui/empty-note";
import { TurningIcon } from "../../shared/ui/drawings/turning-icon";

/** Newest date first; checkpoints on one date keep the order they were recorded in, latest first. */
export function listed(active: readonly Checkpoint[]): readonly Checkpoint[] {
  return active
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) =>
      left.entry.date === right.entry.date ? right.index - left.index : left.entry.date < right.entry.date ? 1 : -1,
    )
    .map(({ entry }) => entry);
}

/** The column names over a wide list, drawn for the eye only: each row already says what its figures are. */
export function CheckpointHead(): JSX.Element {
  return (
    <div class="checkpoint-head" aria-hidden="true">
      <span>Date</span>
      <span>Note</span>
      <span>Value</span>
    </div>
  );
}

/** What one row says, in the order of the column names: its date, its value, and its note when it has one. */
export function CheckpointCells(props: { readonly entry: Checkpoint }): JSX.Element {
  const { entry } = props;
  return (
    <>
      <span class="checkpoint-date">
        <StagedDate date={entry.date} />
      </span>
      <span class="checkpoint-value">
        <Amount cents={entry.cents} />
      </span>
      {entry.note !== "" && <span class="checkpoint-note">{entry.note}</span>}
    </>
  );
}

/** What a never-confirmed save was, in words, so the person can tell whether to expect it. */
export function PendingDescription(props: {
  readonly command: CheckpointCommand;
  readonly active: readonly Checkpoint[];
}): JSX.Element {
  const { command } = props;
  if (command.kind === "add")
    return (
      <>
        Save of {formatDateLong(command.date)}, <Amount cents={command.cents} />
        {command.note === "" ? "" : `, note "${command.note}"`}
      </>
    );
  const target = props.active.find((entry) => entry.id === command.target);
  return target === undefined ? (
    <>Removal of a checkpoint</>
  ) : (
    <>
      Removal of the checkpoint of {formatDateLong(target.date)}, <Amount cents={target.cents} />
    </>
  );
}

export function PreservedList(props: {
  readonly workbookId: string;
  readonly active: readonly Checkpoint[];
  readonly pending: readonly CheckpointCommand[];
  readonly unreadable: boolean;
  readonly text: (masked: boolean) => string;
}): JSX.Element {
  const [answer, setAnswer] = useState({ words: "", copied: "" });
  // The text view and the copy follow the privacy toggle: with amounts hidden they leave the amounts out.
  const hidden = usePrivacy();
  const text = props.text(hidden);
  // The tick stands for the text that was copied: another one, such as with its amounts, has not been.
  const copied = answer.copied !== "" && answer.copied === text;
  return (
    <Card
      as="section"
      class="checkpoint-preserved"
      title="Kept from another workbook"
      titleId={`preserved-${props.workbookId}`}
      level={3}
      subtitle={
        <>
          These checkpoints belong to a workbook that is not the one connected now. They are kept on this device, read
          only. They are not restored into a new workbook.
          {props.pending.length > 0 ? ` ${saveText.unresolved.checkpointElsewhere}` : ""}
          {props.unreadable ? ` ${saveText.unresolved.checkpointUnreadable}` : ""}
          {hidden ? " Amounts are hidden, so the text below and the copy leave them out." : ""}
        </>
      }
    >
      {props.pending.length > 0 && (
        <ul class="checkpoint-list checkpoint-unconfirmed" aria-label="Unconfirmed saves">
          {props.pending.map((command) => (
            <li key={command.id}>
              <span class="checkpoint-date">Unconfirmed</span>
              <span class="checkpoint-note">
                <PendingDescription command={command} active={props.active} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {props.active.length === 0 ? (
        <EmptyNote icon="checkpoint">No confirmed checkpoints.</EmptyNote>
      ) : (
        <>
          <CheckpointHead />
          <ul class="checkpoint-list">
            {listed(props.active).map((entry) => (
              <li key={entry.id}>
                <CheckpointCells entry={entry} />
              </li>
            ))}
          </ul>
        </>
      )}
      <div class="checkpoint-actions">
        <Button
          disabled={text === ""}
          onClick={() => {
            const clipboard = (navigator as { readonly clipboard?: Clipboard }).clipboard;
            if (clipboard === undefined) {
              setAnswer({ words: "Copying is not available here. Select the text below instead.", copied: "" });
              return;
            }
            void clipboard.writeText(text).then(
              () => {
                setAnswer({ words: "Copied.", copied: text });
              },
              () => {
                setAnswer({ words: "Copying was not allowed. Select the text below instead.", copied: "" });
              },
            );
          }}
        >
          <TurningIcon size={16} icons={["copy", "check"]} shown={copied ? "check" : "copy"} />
          Copy as text
        </Button>
        <LiveStatus as="span">{answer.words}</LiveStatus>
      </div>
      <Field label="The same list as text">
        {(control) => (
          <textarea
            {...control}
            readOnly
            rows={Math.min(8, Math.max(2, props.active.length))}
            value={text}
            aria-label="Checkpoints kept from another workbook, as text"
          />
        )}
      </Field>
    </Card>
  );
}
