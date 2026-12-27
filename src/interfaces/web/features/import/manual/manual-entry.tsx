import { useReportedLock } from "../../../shared/hooks/use-reported-lock";
import { shownIsin } from "../../../../../core/values/isin";
import { StatusTag } from "../../../shared/controls/status-tag";
import { DateField, isLateDate, todayOnDevice } from "../../../presentation/date-field";
import { ShowWhen } from "../../../shared/ui/show-when";
import { CheckField } from "../../../shared/controls/check-field";
import { FundDraftFields } from "./fund-draft-fields";
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateBrief, formatDateLong, parseIsoDate } from "../../../../../core/values/iso-date";
import { formatEuro } from "../../../../../core/values/money";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import { AmountField } from "../../../presentation/amount-field";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { maskNumbers } from "../../../presentation/privacy/privacy-choice";
import { useImportStep } from "../steps/use-import-step";
import { useChangingRows } from "../steps/changing-rows";
import { NamedCard } from "../steps/named-card";
import { CashQuestions } from "../cash-questions";
import type { ManualSheetBuilder, RemoteSave, ReviewStatement } from "../../../../../applications/import/import-model";
import {
  type ManualRow,
  lastPositions,
  manualSource,
  prepareManualStatement,
  priceJumpText,
  priceJumps,
  typedPositions,
  wrongParts,
} from "./manual-statement";
import { CardDisclosure } from "../../../shared/controls/card-disclosure";
import { Field } from "../../../shared/controls/field";
import type { ShareReview } from "../shares/share-answers";
import { countOf } from "../../../presentation/count-text";
import { useFocusAfterRender } from "../../../shared/hooks/use-focus-after-render";
import { Notice } from "../../../shared/controls/notice";
import { LiveStatus } from "../../../shared/controls/live-status";
import { IssueList } from "../../../shared/controls/issue-list";
import { Button } from "../../../shared/controls/actions/button";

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

export function ManualEntry(props: {
  readonly ledger: LedgerState;
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. */
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  /** Lays what was typed out as the bank's own sheet, so it is saved like an imported statement. */
  readonly buildSheet: ManualSheetBuilder;
  /** The units on the retained statements, to tell when a typed share count makes a price jump. */
  readonly units?: readonly StatementUnits[];
  readonly onRecord: (next: LedgerState) => void;
  readonly onSaveLock?: (locked: boolean) => void;
  /** Whether anything typed here is not saved yet. */
  readonly onUnsaved?: (unsaved: boolean) => void;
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
  const [date, setDate] = useState<string>(todayOnDevice);
  const [attempted, setAttempted] = useState(false);
  const [editing, setEditing] = useState(true);
  const [saveLocked, setSaveLocked] = useState(false);
  const [emptyConfirmed, setEmptyConfirmed] = useState(false);
  const [removed, setRemoved] = useState<{ row: EntryRow; index: number } | null>(null);
  const [review, setReview] = useState<{
    statement: ReviewStatement;
    carried: readonly string[];
    date: NonNullable<ReturnType<typeof parseIsoDate>>;
    shares: ShareReview;
    jumps: readonly string[];
    key: string;
  } | null>(null);
  const entry = useRef<HTMLElement>(null);
  // The values, or their review: one of the two is shown, and the other keeps what was typed.
  useImportStep(entry, editing ? "1" : "2", ":scope > :is(form, .review):not([hidden])");
  const funds = useRef<HTMLDivElement>(null);
  const cards = useChangingRows(funds, rows, (row) => row.id);
  const result = prepareManualStatement(rows);
  const chosen = parseIsoDate(date);
  const latest = props.ledger.snapshots.at(-1);
  const last = lastPositions(props.ledger, props.units ?? []);
  const hidden = usePrivacy();
  useReportedLock(
    review !== null ||
      rows.some(
        (row) =>
          row.amount.trim() !== "" ||
          (row.shares ?? "").trim() !== "" ||
          (row.cost ?? "").trim() !== "" ||
          (!row.known && (row.name.trim() !== "" || row.isin.trim() !== "")),
      ),
    props.onUnsaved,
  );
  const sameCount = rows.filter((row) => row.last !== undefined && row.amount.trim() === "").length;

  function update(id: string, field: keyof ManualRow, value: string): void {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }
  function continueReview(event: Event): void {
    event.preventDefault();
    setAttempted(true);
    if (chosen === null || isLateDate(date, todayOnDevice()) || !result.ok || (rows.length === 0 && !emptyConfirmed))
      return;
    focusAfterRender("manual-review-heading");
    setReview({
      statement: result.statement,
      carried: result.carried,
      date: chosen,
      shares: {
        typed: typedPositions(rows),
        last,
        source: (settled) => manualSource(rows, chosen, props.buildSheet, settled),
      },
      jumps: priceJumps(rows, chosen, props.ledger, props.units ?? []).map(priceJumpText),
      key: JSON.stringify([chosen, rows]),
    });
    setEditing(false);
  }
  // Before the review is drawn, or the sheet would show it at full size for one frame and then go back to glide.
  useLayoutEffect(() => {
    props.onStage?.(editing ? 1 : 2);
  }, [editing, props.onStage]);
  function recorded(next: LedgerState): void {
    const savedOn = parseIsoDate(date);
    setRows(startingRows(next));
    setDate(todayOnDevice());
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
    <section ref={entry} class="manual-entry" aria-labelledby="manual-heading">
      <header>
        <h3 id="manual-heading">Values</h3>
        <p class="hint">
          {latest === undefined
            ? "Enter every fund you hold on this date."
            : `Type the new value of each fund. Leave a fund empty when its value is the same as on ${formatDateBrief(latest.date)}.`}
        </p>
      </header>
      <form hidden={!editing} onSubmit={continueReview}>
        <DateField
          id="manual-date"
          label="Statement date"
          hint="The day these values are from. It is today unless you change it."
          required
          value={date}
          onDate={setDate}
          notAfter={todayOnDevice()}
        />
        <div class="manual-funds" ref={funds}>
          {cards.map(({ item: row, leaving }, place) => {
            const index = cards.slice(0, place).filter((card) => !card.leaving).length;
            const checked = prepareManualStatement([row]);
            const errors = attempted && !checked.ok ? checked.errors : [];
            const unchanged = row.last !== undefined && row.amount.trim() === "";
            const before = row.known ? last[row.isin] : undefined;
            const remembered = (before?.shares ?? before?.cost ?? null) !== null;
            // Each part is marked for its own mistake, and points to the list that says what it is.
            const wrong = wrongParts(row);
            const marked = (part: boolean) =>
              errors.length > 0 && part ? { invalid: true, describedBy: `${row.id}-errors` } : {};
            return (
              <NamedCard
                key={row.id}
                class="manual-fund"
                name={row.known ? row.name : `New fund ${String(index + 1)}`}
                data-same={unchanged ? "true" : undefined}
                inert={leaving}
              >
                {row.known ? (
                  <p class="hint">{shownIsin(row.isin) ?? "No ISIN"}</p>
                ) : (
                  <FundDraftFields
                    ids={{ name: `${row.id}-name`, isin: `${row.id}-isin` }}
                    name={row.name}
                    isin={row.isin}
                    marks={{ name: marked(wrong.name), isin: marked(wrong.isin) }}
                    leaving={leaving}
                    onChange={(part, value) => {
                      update(row.id, part, value);
                    }}
                  />
                )}
                <AmountField
                  id={`${row.id}-value`}
                  label="Current value"
                  labelHidden={row.known}
                  required={!row.known && !leaving}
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
                <CardDisclosure summary="Advanced (optional)" class="manual-fund-advanced">
                  <p class="hint">
                    {remembered
                      ? "Leave these empty while they are the same as on the last statement. If money went in or out, you are asked for them next."
                      : "Add what the statement shows to follow this fund's value per share. Leave both empty if you do not have them."}
                  </p>
                  <Field
                    id={`${row.id}-shares`}
                    label="Shares held"
                    hint="The number of shares, for example 12,5"
                    {...marked(wrong.shares)}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder={hidden ? maskNumbers(before?.shares ?? "") : (before?.shares ?? "")}
                        value={row.shares ?? ""}
                        onInput={(event) => {
                          update(row.id, "shares", event.currentTarget.value);
                        }}
                      />
                    )}
                  </Field>
                  <AmountField
                    id={`${row.id}-cost`}
                    label="Cost per share"
                    hint="What one share cost you on average, in euros, for example 45,67"
                    placeholder={before?.cost ?? ""}
                    value={row.cost ?? ""}
                    {...marked(wrong.cost)}
                    onInput={(value) => {
                      update(row.id, "cost", value);
                    }}
                  />
                </CardDisclosure>
                {row.known && (
                  <p id={`${row.id}-removal-help`} class="visually-hidden">
                    If you sold all of this fund, mark it as no longer held. You will review the sale and proceeds
                    before saving.
                  </p>
                )}
                <div class="manual-fund-foot">
                  {row.last !== undefined && (
                    <StatusTag class="manual-fund-state" tone={row.amount.trim() === "" ? "open" : "new"}>
                      {row.amount.trim() === "" ? "Unchanged" : "New value"}
                    </StatusTag>
                  )}
                  <Button
                    level="quiet"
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
                  </Button>
                </div>
              </NamedCard>
            );
          })}
        </div>
        <ShowWhen value={removed}>
          {(gone) => (
            <Notice
              tone="info"
              action={
                <Button
                  id="undo-removed-fund"
                  onClick={() => {
                    focusAfterRender(`${gone.row.id}-${gone.row.known ? "value" : "name"}`);
                    setRows((current) => [...current.slice(0, gone.index), gone.row, ...current.slice(gone.index)]);
                    setRemoved(null);
                  }}
                >
                  Undo removal
                </Button>
              }
            >
              <p>
                {gone.row.name || "Fund"}
                {gone.row.known
                  ? " marked as no longer held in this draft. You will review the sale and proceeds before saving. Saved history is unchanged."
                  : " removed from this draft. Nothing has been saved."}
              </p>
            </Notice>
          )}
        </ShowWhen>
        <Button
          onClick={() => {
            const row = blank();
            focusAfterRender(`${row.id}-name`);
            setRows((current) => [...current, row]);
          }}
        >
          Add a new fund
        </Button>
        <ShowWhen value={rows.length === 0}>
          <CheckField checked={emptyConfirmed} onCheck={setEmptyConfirmed}>
            I hold no funds on this date. Review closures and full proceeds next.
          </CheckField>
        </ShowWhen>
        <ShowWhen value={attempted && !result.ok && result.errors}>
          {(errors) => (
            <Notice tone="error" level={4} title="Check your entries">
              <IssueList items={errors} />
            </Notice>
          )}
        </ShowWhen>
        <ShowWhen value={attempted && rows.length === 0 && !emptyConfirmed}>
          <LiveStatus class="field-error" urgent>
            Confirm that no funds are held, or add a fund.
          </LiveStatus>
        </ShowWhen>
        <LiveStatus as="div" class="manual-total" data-complete={result.ok} quietAtFirst>
          <span>{countOf(rows.length, "fund")}</span>
          <strong>
            {result.ok ? <Amount cents={result.statement.fundsSubtotal} /> : "Complete the values to see the total"}
          </strong>
        </LiveStatus>
        <ShowWhen value={sameCount > 0}>
          {() => (
            <LiveStatus class="hint manual-same-note">
              {sameCount === rows.length
                ? "Every fund keeps the value of the last statement."
                : `${countOf(sameCount, "fund keeps", "funds keep")} the value of the last statement.`}{" "}
              You will see this again before saving.
            </LiveStatus>
          )}
        </ShowWhen>
        <p class="hint">
          Nothing is saved until you confirm. Switching entry methods keeps this draft; reloading discards it.
        </p>
        <Button level="primary" type="submit">
          Continue
        </Button>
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
          <Button
            level="quiet"
            disabled={saveLocked}
            onClick={() => {
              focusAfterRender("manual-date");
              setEditing(true);
            }}
          >
            Back to values
          </Button>
          {review.jumps.length > 0 && (
            <Notice tone="warning" level={4} title="Check the number of shares">
              <IssueList items={review.jumps} />
            </Notice>
          )}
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
            shares={review.shares}
          />
        </div>
      )}
    </section>
  );
}
