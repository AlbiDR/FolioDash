import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { DateField, todayOnDevice } from "../../presentation/date-field";
import { FilePicker } from "../../shared/controls/file-picker";
import { AmountField } from "../../presentation/amount-field";
import { RadioChoices } from "../../shared/controls/radio-choices";
import type { StatementSource } from "../../../../applications/ledger/ledger-service";
import type { ReviewStatement } from "../../../../applications/import/import-model";
import type { DraftRow } from "./backfill-types";
import { type ManualRow, wrongParts } from "./manual/manual-statement";
import { FundDraftFields } from "./manual/fund-draft-fields";
import { useChangingRows } from "./steps/changing-rows";
import { NamedCard } from "./steps/named-card";
import { LiveStatus } from "../../shared/controls/live-status";
import { ShowWhen } from "../../shared/ui/show-when";
import { Button } from "../../shared/controls/actions/button";

const METHODS = [
  ["manual", "Enter manually"],
  ["file", "Import a bank statement"],
] as const;

/** The funds typed in so far. It starts afresh each time its room opens, so a fund that was removed never comes back. */
function DraftFunds(
  props: Pick<Parameters<typeof BackfillValuesForm>[0], "rows" | "setRows" | "update" | "refused" | "focusAfterRender">,
): JSX.Element {
  const { rows, setRows, update, focusAfterRender } = props;
  const marked = (part: boolean) => (props.refused && part ? { invalid: true, describedBy: "backfill-problem" } : {});
  const funds = useRef<HTMLDivElement>(null);
  const cards = useChangingRows(funds, rows, (row) => String(row.id));
  return (
    <div class="manual-funds" ref={funds}>
      {cards.map(({ item: row, leaving }, place) => {
        const index = cards.slice(0, place).filter((card) => !card.leaving).length;
        return (
          <NamedCard key={row.id} class="manual-fund" name={`Fund ${String(index + 1)}`} inert={leaving}>
            <FundDraftFields
              ids={{ name: `backfill-name-${String(row.id)}`, isin: `backfill-isin-${String(row.id)}` }}
              name={row.name}
              isin={row.isin}
              marks={{ name: marked(wrongParts(row).name), isin: marked(wrongParts(row).isin) }}
              leaving={leaving}
              onChange={(part, value) => {
                update(row.id, part, value);
              }}
            />
            <AmountField
              id={`backfill-value-${String(row.id)}`}
              label="Value"
              required={!leaving}
              value={row.amount}
              {...marked(wrongParts(row).amount)}
              onInput={(value) => {
                update(row.id, "amount", value);
              }}
            />
            <div class="manual-fund-foot">
              <Button
                level="quiet"
                aria-label={`Remove ${row.name.trim() || `fund ${String(index + 1)}`} from this draft`}
                onClick={() => {
                  const next = rows[index + 1] ?? rows[index - 1];
                  focusAfterRender(next === undefined ? "backfill-add-fund" : `backfill-name-${String(next.id)}`);
                  setRows((current) => current.filter((item) => item.id !== row.id));
                }}
              >
                Remove fund
              </Button>
            </div>
          </NamedCard>
        );
      })}
    </div>
  );
}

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
    focusAfterRender,
  } = props;
  const typing = mode === "manual";
  const actions = useRef<HTMLDivElement>(null);
  const buttons = useChangingRows(actions, typing ? (["add", "review"] as const) : (["review"] as const), String);
  return (
    <form onSubmit={nextValues}>
      <fieldset class="choice">
        <legend>How would you like to add this month?</legend>
        <div class="radio-pair">
          <RadioChoices name="backfill-method" value={mode} choices={METHODS} onChoose={setMode} />
        </div>
      </fieldset>
      <ShowWhen value={!typing}>
        <FilePicker
          id="backfill-file"
          label="Bank statement (.xlsx)"
          kind="excel"
          disabled={reading}
          onChoose={([file]) => void chooseFile(file)}
          note={
            fileStatement !== null && (
              <LiveStatus class="hint">Statement ready: {fileStatement.source.sheetName}</LiveStatus>
            )
          }
        />
      </ShowWhen>
      <DateField
        id="backfill-date"
        label="Valuation date"
        required
        value={date}
        onDate={setDate}
        notAfter={todayOnDevice()}
      />
      <ShowWhen value={typing && rows.length > 0}>
        <DraftFunds
          rows={rows}
          setRows={setRows}
          update={props.update}
          refused={props.refused}
          focusAfterRender={focusAfterRender}
        />
      </ShowWhen>
      <div class="step-actions" ref={actions}>
        {buttons.map(({ item, leaving }) =>
          item === "add" ? (
            <Button
              key={item}
              id="backfill-add-fund"
              inert={leaving}
              onClick={() => {
                const id = Math.max(0, ...rows.map((row) => row.id)) + 1;
                focusAfterRender(`backfill-name-${String(id)}`);
                setRows((current) => [...current, { id, name: "", isin: "", amount: "" }]);
              }}
            >
              Add another fund
            </Button>
          ) : (
            <Button key={item} type="submit" level="primary" disabled={reading}>
              Review this month
            </Button>
          ),
        )}
      </div>
    </form>
  );
}
