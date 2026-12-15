import { Presence } from "../../shared/ui/presence";
import { ShowWhen } from "../../shared/ui/show-when";
import { Field } from "../../shared/controls/field";
import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateBrief, formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { formatEuro } from "../../../../core/values/money";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { AmountField } from "../../presentation/amount-field";
import { Amount } from "../../presentation/privacy/privacy";
import { CashQuestions } from "./cash-questions";
import type { RemoteSave, ReviewStatement } from "../../../../applications/import/import-model";
import { type ManualRow, prepareManualStatement, wrongParts } from "./manual-statement";
import { countOf } from "../../presentation/count-text";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { Notice } from "../../shared/controls/notice";

interface EntryRow extends ManualRow {
  readonly id: string;
  readonly known: boolean;
}
function startingRows(ledger: LedgerState): EntryRow[] {
  const latest = ledger.snapshots.at(-1);
  return ledger.funds
    .filter((fund) => latest?.holdings[fund.isin]?.status === "active")
    .map((fund) => {
      const last = latest?.holdings[fund.isin]?.value;
      return {
        id: `known-${fund.isin}`,
        known: true,
        name: fund.name,
        isin: fund.isin,
        amount: "",
        ...(last === undefined ? {} : { last }),
      };
    });
}

/** The date a person most likely means: today, in their own calendar. */
function today(): string {
  const now = new Date();
  const two = (value: number): string => String(value).padStart(2, "0");
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function ManualEntry(props: {
  readonly ledger: LedgerState;
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. */
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  readonly onSaveLock?: (locked: boolean) => void;
  /** Which step the person is on: 1 typing the values, 2 answering about money. */
  readonly onStage?: (stage: 1 | 2) => void;
  /** Tells the page a statement was recorded, which then says so once for every way of adding one. */
  readonly onSaved?: (date: IsoDate) => void;
}): JSX.Element {
  const sequence = useRef(0);
  const focusAfterRender = useFocusAfterRender();
  const blank = (): EntryRow => ({
    id: `new-${String(++sequence.current)}`,
    known: false,
    name: "",
    isin: "",
    amount: "",
  });
  const [rows, setRows] = useState<EntryRow[]>(() => {
    const held = startingRows(props.ledger);
    return held.length ? held : [blank()];
  });
  const [date, setDate] = useState(today);
  const [attempted, setAttempted] = useState(false);
  const [editing, setEditing] = useState(true);
  const [saveLocked, setSaveLocked] = useState(false);
  const [emptyConfirmed, setEmptyConfirmed] = useState(false);
  const [removed, setRemoved] = useState<{ row: EntryRow; index: number } | null>(null);
  const [restoredId, setRestoredId] = useState<string | null>(null);
  const [review, setReview] = useState<{
    statement: ReviewStatement;
    carried: readonly string[];
    date: NonNullable<ReturnType<typeof parseIsoDate>>;
    key: string;
  } | null>(null);
  const result = prepareManualStatement(rows);
  const chosen = parseIsoDate(date);
  const latest = props.ledger.snapshots.at(-1);
  const sameCount = rows.filter((row) => row.last !== undefined && row.amount.trim() === "").length;

  function update(id: string, field: keyof ManualRow, value: string): void {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }
  function continueReview(event: Event): void {
    event.preventDefault();
    setAttempted(true);
    if (chosen === null || !result.ok || (rows.length === 0 && !emptyConfirmed)) return;
    focusAfterRender("manual-review-heading");
    setReview({
      statement: result.statement,
      carried: result.carried,
      date: chosen,
      key: JSON.stringify([chosen, rows]),
    });
    setEditing(false);
  }
  useEffect(() => {
    props.onStage?.(editing ? 1 : 2);
  }, [editing, props.onStage]);
  function recorded(next: LedgerState): void {
    const savedOn = parseIsoDate(date);
    setRows(startingRows(next));
    setDate(today());
    setReview(null);
    setEditing(true);
    setAttempted(false);
    setRemoved(null);
    setEmptyConfirmed(false);
    setSaveLocked(false);
    props.onSaveLock?.(false);
    props.onRecord(next);
    if (savedOn !== null) props.onSaved?.(savedOn);
  }
  const lock = (locked: boolean): void => {
    setSaveLocked(locked);
    props.onSaveLock?.(locked);
  };

  return (
    <section class="manual-entry" aria-labelledby="manual-heading">
      <header>
        <h3 id="manual-heading">Values</h3>
        <p class="hint">
          {latest === undefined
            ? "Enter every fund you hold on this date."
            : `Type the new value of each fund. Leave a fund empty when its value is the same as on ${formatDateBrief(latest.date)}.`}
        </p>
      </header>
      <form hidden={!editing} onSubmit={continueReview}>
        <Field
          id="manual-date"
          label="Statement date"
          hint="The day these values are from. It is today unless you change it."
        >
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
        <div class="manual-funds">
          {rows.map((row, index) => {
            const checked = prepareManualStatement([row]);
            const errors = attempted && !checked.ok ? checked.errors : [];
            const unchanged = row.last !== undefined && row.amount.trim() === "";
            // Each part is marked for its own mistake, and points to the list that says what it is.
            const wrong = wrongParts(row);
            const marked = (part: boolean) =>
              errors.length > 0 && part ? { invalid: true, describedBy: `${row.id}-errors` } : {};
            return (
              <fieldset
                key={row.id}
                class={`manual-fund${restoredId === row.id ? " restored-fund" : ""}`}
                data-same={unchanged ? "true" : undefined}
              >
                <legend>{row.known ? row.name : `New fund ${String(index + 1)}`}</legend>
                {row.known ? (
                  <p class="hint">{row.isin}</p>
                ) : (
                  <>
                    <Field id={`${row.id}-name`} label="Fund name" {...marked(wrong.name)}>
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
                    <Field id={`${row.id}-isin`} label="ISIN" {...marked(wrong.isin)}>
                      {(control) => (
                        <input
                          {...control}
                          required
                          autoCapitalize="characters"
                          spellcheck={false}
                          value={row.isin}
                          onInput={(event) => {
                            update(row.id, "isin", event.currentTarget.value.toUpperCase());
                          }}
                        />
                      )}
                    </Field>
                  </>
                )}
                <AmountField
                  id={`${row.id}-value`}
                  label="Current value"
                  labelHidden={row.known}
                  required={!row.known}
                  placeholder={row.last === undefined ? "10.000,00" : formatEuro(row.last).replace("€", "")}
                  value={row.amount}
                  {...marked(wrong.amount)}
                  hint={
                    row.known
                      ? "Leave empty if the value is the same as on the last statement. Enter 0 for a zero value."
                      : "Comma for decimals. Enter 0 explicitly for a zero value."
                  }
                  hintHidden={row.known}
                  onInput={(value) => {
                    update(row.id, "amount", value);
                  }}
                />
                <ShowWhen value={errors}>
                  {(errors) => (
                    <ul id={`${row.id}-errors`} class="field-error">
                      {errors.map((error) => (
                        <li key={error}>{error.replace("Fund 1: ", "")}</li>
                      ))}
                    </ul>
                  )}
                </ShowWhen>
                {row.known && (
                  <p id={`${row.id}-removal-help`} class="visually-hidden">
                    If you sold all of this fund, mark it as no longer held. You will review the sale and proceeds
                    before saving.
                  </p>
                )}
                <div class="manual-fund-foot">
                  {row.last !== undefined && (
                    <span class="manual-fund-state" data-same={row.amount.trim() === "" ? "true" : "false"}>
                      {row.amount.trim() === "" ? "Unchanged" : "New value"}
                    </span>
                  )}
                  <button
                    type="button"
                    class="link-button"
                    aria-label={
                      row.known
                        ? `Mark ${row.name} as no longer held`
                        : `Remove ${row.name.trim() || `new fund ${String(index + 1)}`} from this entry`
                    }
                    aria-describedby={row.known ? `${row.id}-removal-help` : undefined}
                    onClick={() => {
                      focusAfterRender("undo-removed-fund");
                      setRemoved({ row, index });
                      setRows((current) => current.filter((item) => item.id !== row.id));
                      setEmptyConfirmed(false);
                    }}
                  >
                    {row.known ? "Sold completely" : "Remove fund"}
                  </button>
                </div>
              </fieldset>
            );
          })}
        </div>
        <Presence show={removed !== null}>
          {removed !== null && (
            <Notice
              tone="info"
              action={
                <button
                  id="undo-removed-fund"
                  type="button"
                  onClick={() => {
                    focusAfterRender(`${removed.row.id}-${removed.row.known ? "value" : "name"}`);
                    setRestoredId(removed.row.id);
                    setRows((current) => [
                      ...current.slice(0, removed.index),
                      removed.row,
                      ...current.slice(removed.index),
                    ]);
                    setRemoved(null);
                  }}
                >
                  Undo removal
                </button>
              }
            >
              {removed.row.name || "Fund"}
              {removed.row.known
                ? " marked as no longer held in this draft. You will review the sale and proceeds before saving. Saved history is unchanged."
                : " removed from this draft. Nothing has been saved."}
            </Notice>
          )}
        </Presence>
        <button
          type="button"
          onClick={() => {
            const row = blank();
            focusAfterRender(`${row.id}-name`);
            setRows((current) => [...current, row]);
          }}
        >
          Add a new fund
        </button>
        {rows.length === 0 && (
          <label>
            <input
              type="checkbox"
              checked={emptyConfirmed}
              onChange={(event) => {
                setEmptyConfirmed(event.currentTarget.checked);
              }}
            />{" "}
            I hold no funds on this date. Review closures and full proceeds next.
          </label>
        )}
        <Presence show={attempted && !result.ok}>
          {attempted && !result.ok && (
            <Notice tone="error" level={4} title="Check your entries">
              <ul>
                {result.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </Notice>
          )}
        </Presence>
        {attempted && rows.length === 0 && !emptyConfirmed && (
          <p role="alert">Confirm that no funds are held, or add a fund.</p>
        )}
        <div class="manual-total" data-complete={result.ok} aria-live="polite">
          <span>{countOf(rows.length, "fund")}</span>
          <strong>
            {result.ok ? <Amount cents={result.statement.fundsSubtotal} /> : "Complete the values to see the total"}
          </strong>
        </div>
        <ShowWhen value={sameCount > 0}>
          {() => (
            <p class="hint manual-same-note" role="status">
              {sameCount === rows.length
                ? "Every fund keeps the value of the last statement."
                : `${countOf(sameCount, "fund")} keep${sameCount === 1 ? "s" : ""} the value of the last statement.`}{" "}
              You will see this again before saving.
            </p>
          )}
        </ShowWhen>
        <p class="hint">
          Nothing is saved until you confirm. Switching entry methods keeps this draft; reloading discards it.
        </p>
        <button class="primary" type="submit">
          Continue
        </button>
      </form>
      {review !== null && (
        <div hidden={editing} class="review">
          <h3 id="manual-review-heading" tabIndex={-1}>
            Check before saving
          </h3>
          <p class="manual-review-summary">
            {formatDateLong(review.date)} / {countOf(review.statement.funds.length, "fund")} /{" "}
            <Amount cents={review.statement.fundsSubtotal} />
            {review.carried.length > 0 && ` / ${countOf(review.carried.length, "fund")} at the last value`}
          </p>
          <button
            type="button"
            class="quiet-action"
            disabled={saveLocked}
            onClick={() => {
              focusAfterRender("manual-date");
              setEditing(true);
            }}
          >
            Back to values
          </button>
          <CashQuestions
            key={review.key}
            statement={review.statement}
            date={review.date}
            ledger={props.ledger}
            createRevision={props.createRevision}
            onRecord={recorded}
            onSaveLock={lock}
            {...(props.save === undefined ? {} : { save: props.save })}
            workbookId={props.workbookId}
          />
        </div>
      )}
    </section>
  );
}
