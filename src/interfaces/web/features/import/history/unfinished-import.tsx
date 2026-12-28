import type { JSX } from "preact";
import { useMemo, useState } from "preact/hooks";
import type { ImportDraft } from "../../../../../applications/import/import-draft";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { Button } from "../../../shared/controls/actions/button";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { Notice } from "../../../shared/controls/notice";
import { type MoneyDraft } from "../money/money-draft";
import { planMoney } from "../money/money-plan";

/** What is still open, where the person had come to the money. */
function answersLeft(draft: ImportDraft, ledger: LedgerState, units: readonly StatementUnits[]): string {
  if (!draft.asking) return "";
  const entries = draft.entries.flatMap(({ id, date: day, selected, sheet: { outcome } }) => {
    const date = parseIsoDate(day);
    return selected && date !== null && outcome.ok ? [{ id, date, statement: outcome.statement }] : [];
  });
  const { missing } = planMoney(ledger, units, entries, draft.answers as MoneyDraft);
  return missing === 0 ? " Every answer is given." : ` ${countOf(missing, "answer is", "answers are")} still missing.`;
}

/** An import that was left before it was saved, with the way on and the way to be rid of it. */
export function UnfinishedImport(props: {
  readonly draft: ImportDraft;
  readonly ledger: LedgerState;
  readonly units: readonly StatementUnits[];
  readonly disabled: boolean;
  readonly onGoOn: () => void;
  readonly onDiscard: () => void;
}): JSX.Element {
  const { draft, ledger, units, disabled } = props;
  const [asking, setAsking] = useState(false);
  const left = useMemo(() => answersLeft(draft, ledger, units), [draft, ledger, units]);
  return (
    <Notice
      tone="info"
      role="region"
      title="You have an unfinished import"
      action={
        <ConfirmAction
          look="plain"
          asking={asking}
          onAsk={setAsking}
          beside={
            <Button level="primary" disabled={disabled} onClick={props.onGoOn}>
              Go on
            </Button>
          }
          label="Discard it"
          level="quiet"
          question="Discard this import?"
          confirmLabel="Yes, discard it"
          keepLabel="Keep it"
          disabled={disabled}
          onConfirm={props.onDiscard}
        >
          <p>What you typed and answered here is gone. What is saved in your spreadsheet stays.</p>
        </ConfirmAction>
      }
    >
      <p>
        {countOf(draft.entries.length, "statement")}, not saved yet.{left}
      </p>
    </Notice>
  );
}
