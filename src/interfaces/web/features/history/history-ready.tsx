import type { JSX, RefObject } from "preact";
import type { HistoryStatement } from "../../../../applications/import/history-import";
import { formatDateLong } from "../../../../core/values/iso-date";
import type { Ready } from "./history-phase";
import { countOf } from "../../presentation/count-text";
import { Notice } from "../../shared/controls/notice";
import { Button } from "../../shared/controls/actions/button";

/** What a chosen history file holds and what saving it will do. Starting is offered only when a save is possible. */
export function HistoryReady(props: {
  readonly phase: Ready;
  readonly fileName: string;
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly onStart?: () => void;
  /** Another file is being read: nothing starts from this one any more. */
  readonly waiting?: boolean;
}): JSX.Element {
  const { phase, fileName } = props;
  const withSource = phase.statements.some((statement: HistoryStatement) => statement.source !== undefined);
  const nothingToDo = phase.toSave.length === 0 && !(phase.alreadyRecorded > 0 && withSource);
  return (
    <Notice
      tone="result"
      title="Ready"
      titleRef={props.heading}
      action={
        !nothingToDo &&
        props.onStart !== undefined && (
          <Button level="primary" onClick={props.waiting === true ? undefined : props.onStart}>
            {phase.toSave.length > 0
              ? `Save ${countOf(phase.toSave.length, "new month")} and attach bank statements`
              : "Check and attach bank statements"}
          </Button>
        )
      }
    >
      <p>
        {fileName} holds {phase.statements.length} statements, from {formatDateLong(phase.statements[0]?.date as never)}{" "}
        to {formatDateLong(phase.statements[phase.statements.length - 1]?.date as never)}. Your spreadsheet already
        holds {phase.alreadyRecorded}; {countOf(phase.toSave.length, "new month")} will be saved.
      </p>
      {withSource && (
        <p>
          Each month in this file carries its exact bank statement. Any month your spreadsheet holds without its
          statement gets it attached, in one step. The figures already saved do not change, and a statement that does
          not reproduce its month is refused.
        </p>
      )}
      {nothingToDo && <p class="notice-next">Nothing to do: the spreadsheet already holds this whole history.</p>}
    </Notice>
  );
}
