import type { JSX } from "preact";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { useState } from "preact/hooks";
import { type IsoDate, formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { Amount } from "../../presentation/privacy/privacy";
import type { DateSource } from "../../../../core/statements/statement-date";
import type { ImportReview, RemoteSave } from "../../../../applications/import/import-model";
import { CashQuestions } from "./cash-questions";
import { Issues, Statement } from "./import-statement";
import { countOf } from "../../presentation/count-text";
import { Notice } from "../../shared/controls/notice";

const SOURCE_TEXT: Readonly<Record<DateSource, string>> = {
  "file-created": "from when the bank created the file",
  "file-name": "from the file name",
  "file-modified": "from when the file was last saved",
};

export function Review(props: {
  readonly review: Extract<ImportReview, { status: "reviewed" }>;
  readonly sheetIndex: number;
  readonly onSheet: (index: number) => void;
  readonly date: string;
  readonly onDate: (value: string) => void;
  readonly ledger: LedgerState;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState, date: IsoDate) => void;
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. */
  readonly workbookId: string | undefined;
  readonly onSaveLock?: (locked: boolean) => void;
  readonly locked?: boolean;
}): JSX.Element {
  const { review, sheetIndex, date } = props;
  // This file review and its answers belong to the ledger the reviewer started from.
  const [reviewedLedger] = useState(props.ledger);
  const chosen = parseIsoDate(date);
  const sheet = review.sheets[sheetIndex];

  return (
    <div class="review">
      <div class="review-intro">
        <h3>Read from your file</h3>
        <p>Check the date, then answer the one question below.</p>
      </div>

      <Field
        id="statement-date"
        label="Statement date"
        class="statement-date"
        hint={
          <>
            {chosen === null ? "Choose the day this statement was exported" : formatDateLong(chosen)}
            {review.dateCandidate === null ? "" : `, ${SOURCE_TEXT[review.dateCandidate.source]}`}.
          </>
        }
      >
        {(control) => (
          <input
            {...control}
            type="date"
            disabled={props.locked}
            value={date}
            onInput={(event) => {
              props.onDate(event.currentTarget.value);
            }}
          />
        )}
      </Field>

      {review.sheets.length === 0 ? (
        <Notice tone="error" level={4} title="No holdings sheet found">
          <p>
            None of the sheets in this file match the supported Fideuram holdings layout. Choose the file exactly as the
            bank exported it.
          </p>
        </Notice>
      ) : (
        <>
          {review.sheets.length > 1 && (
            <SelectField
              id="sheet-choice"
              label="Sheet to import"
              disabled={props.locked}
              value={String(sheetIndex)}
              onChange={(value) => {
                props.onSheet(Number(value));
              }}
            >
              {review.sheets.map((entry, index) => (
                <option key={entry.name} value={String(index)}>
                  {entry.name}
                  {entry.outcome.ok ? "" : " (has problems)"}
                </option>
              ))}
            </SelectField>
          )}
          {sheet === undefined ? null : sheet.outcome.ok ? (
            <>
              <section class="review-holdings" aria-label="Statement holdings">
                <Statement statement={sheet.outcome.statement} />
              </section>
              {chosen === null ? (
                <p>Choose the statement date above to continue.</p>
              ) : (
                <CashQuestions
                  key={`${sheet.name}-${chosen}`}
                  statement={sheet.outcome.statement}
                  date={chosen}
                  ledger={reviewedLedger}
                  createRevision={props.createRevision}
                  source={{ sheetName: sheet.name, sheet: sheet.raw }}
                  {...(props.save === undefined ? {} : { save: props.save })}
                  workbookId={props.workbookId}
                  {...(props.onSaveLock === undefined ? {} : { onSaveLock: props.onSaveLock })}
                  onRecord={(next) => {
                    props.onRecord(next, chosen);
                  }}
                />
              )}
            </>
          ) : (
            <Issues issues={sheet.outcome.issues} />
          )}
        </>
      )}
    </div>
  );
}

export function RecordedSummary(props: { readonly ledger: LedgerState }): JSX.Element | null {
  const latest = props.ledger.snapshots[props.ledger.snapshots.length - 1];
  if (latest === undefined) return null;
  return (
    <section aria-labelledby="recorded-heading" class="recorded">
      <h3 id="recorded-heading">Saved in this browser tab only</h3>
      <p>
        {countOf(props.ledger.snapshots.length, "statement")}, latest {formatDateLong(latest.date)}. This is kept only
        while this page stays open; saving to Google is not connected yet.
      </p>
      <table class="funds">
        <thead>
          <tr>
            <th scope="col">Fund</th>
            <th scope="col">Value</th>
            <th scope="col">Net invested</th>
          </tr>
        </thead>
        <tbody>
          {props.ledger.funds.map((fund) => {
            const holding = latest.holdings[fund.isin];
            return holding === undefined ? null : (
              <tr key={fund.isin}>
                <th scope="row">
                  {fund.name}
                  <span class="fund-isin">{holding.status === "closed" ? "Closed" : "Active"}</span>
                </th>
                <td>
                  <Amount cents={holding.value} />
                </td>
                <td>
                  <Amount cents={holding.netInvested} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
