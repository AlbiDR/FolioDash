import type { JSX } from "preact";
import { Field } from "../../shared/controls/field";
import { AmountField } from "../../presentation/amount-field";
import { RadioChoices } from "../../shared/controls/radio-choices";
import type { StatementSource } from "../../../../applications/ledger/ledger-service";
import type { ReviewStatement } from "../../../../applications/import/import-model";
import type { DraftRow } from "./backfill-types";
import { type ManualRow, wrongParts } from "./manual/manual-statement";

const METHODS = [
  ["manual", "Enter manually"],
  ["file", "Import a bank statement"],
] as const;

/** The first step: how the earlier month is supplied, its date and, when typed in, its funds. */
export function BackfillValuesForm(props: {
  readonly nextValues: (event: Event) => void;
  readonly mode: "manual" | "file";
  readonly setMode: (mode: "manual" | "file") => void;
  readonly reading: boolean;
  readonly chooseFile: (file: File) => Promise<void>;
  readonly fileStatement: { statement: ReviewStatement; source: StatementSource } | null;
  readonly date: string;
  readonly setDate: (date: string) => void;
  readonly rows: readonly DraftRow[];
  readonly setRows: (update: (current: readonly DraftRow[]) => readonly DraftRow[]) => void;
  readonly update: (id: number, field: keyof ManualRow, value: string) => void;
  /** The last attempt to continue was refused, so each part that cannot be used is marked. */
  readonly refused: boolean;
  readonly focusAfterRender: (id: string) => void;
}): JSX.Element {
  const {
    nextValues,
    mode,
    setMode,
    reading,
    chooseFile,
    fileStatement,
    date,
    setDate,
    rows,
    setRows,
    update,
    focusAfterRender,
  } = props;
  const marked = (part: boolean) => (props.refused && part ? { invalid: true, describedBy: "backfill-problem" } : {});
  return (
    <form onSubmit={nextValues}>
      <fieldset class="choice">
        <legend>How would you like to add this month?</legend>
        <RadioChoices name="backfill-method" value={mode} choices={METHODS} onChoose={setMode} />
      </fieldset>
      {mode === "file" && (
        <Field
          id="backfill-file"
          label="Bank statement (.xlsx)"
          note={fileStatement !== null && <p role="status">Statement ready: {fileStatement.source.sheetName}</p>}
        >
          {(control) => (
            <input
              {...control}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={reading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file !== undefined) void chooseFile(file);
              }}
            />
          )}
        </Field>
      )}
      <Field id="backfill-date" label="Valuation date">
        {(control) => (
          <input
            {...control}
            type="date"
            required
            value={date}
            onInput={(event) => {
              setDate(event.currentTarget.value);
            }}
          />
        )}
      </Field>
      {mode === "manual" &&
        rows.map((row, index) => (
          <fieldset key={row.id} class="manual-fund">
            <legend>Fund {index + 1}</legend>
            <Field id={`backfill-name-${String(row.id)}`} label="Fund name" {...marked(wrongParts(row).name)}>
              {(control) => (
                <input
                  {...control}
                  required
                  value={row.name}
                  onInput={(event) => {
                    update(row.id, "name", event.currentTarget.value);
                  }}
                />
              )}
            </Field>
            <Field
              id={`backfill-isin-${String(row.id)}`}
              label="ISIN"
              hint="The fund's 12-character code"
              {...marked(wrongParts(row).isin)}
            >
              {(control) => (
                <input
                  {...control}
                  required
                  value={row.isin}
                  onInput={(event) => {
                    update(row.id, "isin", event.currentTarget.value.toUpperCase());
                  }}
                />
              )}
            </Field>
            <AmountField
              id={`backfill-value-${String(row.id)}`}
              label="Value"
              required
              value={row.amount}
              {...marked(wrongParts(row).amount)}
              onInput={(value) => {
                update(row.id, "amount", value);
              }}
            />
            <button
              type="button"
              aria-label={`Remove ${row.name.trim() || `fund ${String(index + 1)}`} from this draft`}
              onClick={() => {
                const next = rows[index + 1] ?? rows[index - 1];
                focusAfterRender(next === undefined ? "backfill-add-fund" : `backfill-name-${String(next.id)}`);
                setRows((current) => current.filter((item) => item.id !== row.id));
              }}
            >
              Remove fund
            </button>
          </fieldset>
        ))}
      {mode === "manual" && (
        <button
          id="backfill-add-fund"
          type="button"
          onClick={() => {
            const id = Math.max(0, ...rows.map((row) => row.id)) + 1;
            focusAfterRender(`backfill-name-${String(id)}`);
            setRows((current) => [...current, { id, name: "", isin: "", amount: "" }]);
          }}
        >
          Add another fund
        </button>
      )}
      <button type="submit" class="primary" disabled={reading}>
        Review this month
      </button>
    </form>
  );
}
