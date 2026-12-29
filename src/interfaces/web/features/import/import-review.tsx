import type { JSX } from "preact";
import { DateField, isLateDate, todayOnDevice } from "../../presentation/date-field";
import { SelectField } from "../../shared/controls/select-field";
import { useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { Amount } from "../../presentation/privacy/privacy";
import { dateDoubt, dateDoubtText } from "../../../../core/statements/statement-date-doubt";
import { isOlderDay, savedDayText } from "../../../../applications/import/excel-history";
import type { StatementUnits } from "../../../../core/portfolio/share-price";
import { statementDateIssue } from "../../../../core/statements/import-plan";
import { Button } from "../../shared/controls/actions/button";
import { useImportStep } from "./steps/use-import-step";
import { StatementDay } from "./steps/statement-day";
import type { DateSource } from "../../../../core/statements/statement-date";
import type { ImportReview, RemoteSave } from "../../../../applications/import/import-model";
import { CashQuestions } from "./cash-questions";
import { Issues, Statement } from "./import-statement";
import { countOf } from "../../presentation/count-text";
import { Notice } from "../../shared/controls/notice";
import { saveText } from "../../presentation/save-text";

const SOURCE_TEXT: Readonly<Record<DateSource, string>> = {
  "file-created": "from when the bank created the file",
  "file-name": "from the file name",
  "file-modified": "from when the file was last saved",
};

export function Review(props: {
  readonly review: Extract<ImportReview, { status: "reviewed" }>;
  readonly fileName: string;
  /** A saved statement is being replaced, so the ways to add another one do not apply. */
  readonly correcting: boolean;
  readonly listed: Readonly<Record<string, string>>;
  /** The shares of the statements already saved. */
  readonly units?: readonly StatementUnits[];
  /** Puts a statement from before the latest saved one in the list. */
  readonly onEarlier: () => void;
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
  readonly onChecking: (checking: boolean) => void;
}): JSX.Element {
  const { review, sheetIndex, date } = props;
  // This file review and its answers belong to the ledger the reviewer started from.
  const [reviewedLedger] = useState(props.ledger);
  /** What the answers come to is on screen, alone: the file, its day and the questions wait behind it. */
  const [checking, setChecking] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [doubt, setDoubt] = useState(() =>
    review.dateCandidate === null
      ? null
      : dateDoubt(review.dateCandidate, [props.fileName, ...review.sheets.map((entry) => entry.name)]),
  );
  const today = todayOnDevice();
  const chosen = isLateDate(date, today) ? null : parseIsoDate(date);
  const sheet = review.sheets[sheetIndex];
  const cadence = props.save?.cadence ?? "monthly";
  const previous = reviewedLedger.snapshots.at(-1)?.date;
  const older = !props.correcting && chosen !== null && isOlderDay(chosen, reviewedLedger);
  /** Said here, before any question: the save would refuse this day whatever the answers are. */
  const refusal =
    chosen === null
      ? null
      : props.correcting
        ? (statementDateIssue(chosen, previous, cadence)?.message ?? null)
        : savedDayText(chosen, reviewedLedger, cadence);

  /** What the questions are about, once the sheet can be read and its day fits. */
  const asked =
    sheet?.outcome.ok === true && doubt === null && refusal === null && !older && chosen !== null
      ? { name: sheet.name, raw: sheet.raw, statement: sheet.outcome.statement, date: chosen }
      : null;
  useImportStep(root, checking ? "2" : "1", ":scope > .review-step:not([hidden])");

  return (
    <div class="review" ref={root}>
      <div class="review-step" hidden={checking}>
        <div class="review-intro">
          <h3>Read from your file</h3>
          <p>Check the date, then answer the one question below.</p>
        </div>

        {doubt !== null && review.dateCandidate !== null ? (
          <StatementDay
            id="statement-date"
            question={{
              title: "Which day is this statement from?",
              message: dateDoubtText(doubt, review.dateCandidate.date),
            }}
            proposed={doubt.suggested}
            disabled={props.locked}
            onDay={(day) => {
              setDoubt(null);
              props.onDate(day);
            }}
          />
        ) : (
          <DateField
            id="statement-date"
            label="Statement date"
            class="statement-date"
            hint={
              <>
                {chosen === null ? "Choose the day this statement was exported" : formatDateLong(chosen)}
                {review.dateCandidate === null || review.dateCandidate.date !== chosen
                  ? ""
                  : `, ${SOURCE_TEXT[review.dateCandidate.source]}`}
                .
              </>
            }
            value={date}
            onDate={props.onDate}
            notAfter={today}
            disabled={props.locked}
          />
        )}

        {review.sheets.length === 0 ? (
          <Notice tone="error" level={4} title="No holdings sheet found">
            <p>
              None of the sheets in this file match the supported Fideuram holdings layout. Choose the file exactly as
              the bank exported it.
            </p>
          </Notice>
        ) : (
          <>
            {review.sheets.length > 1 && (
              <SelectField
                id="sheet-choice"
                label="Sheet to import"
                class="statement-sheet"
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
                {doubt !== null ? (
                  <p class="hint">Say which day it is from to continue.</p>
                ) : refusal !== null ? (
                  <Notice tone="warning" level={4} title="This statement cannot be added here">
                    <p>{refusal}</p>
                  </Notice>
                ) : older ? (
                  <Notice
                    tone="info"
                    level={4}
                    title="This day is before your last statement"
                    action={<Button onClick={props.onEarlier}>Add it to your history</Button>}
                  >
                    <p>It goes into your history at its own place, and FolioDash asks about its money there.</p>
                  </Notice>
                ) : chosen === null ? (
                  <p class="hint">Choose the statement date above to continue.</p>
                ) : null}
              </>
            ) : (
              <Issues issues={sheet.outcome.issues} />
            )}
          </>
        )}
      </div>
      {asked !== null && (
        <CashQuestions
          key={`${asked.name}-${asked.date}`}
          statement={asked.statement}
          date={asked.date}
          ledger={reviewedLedger}
          listed={props.listed}
          {...(props.units === undefined ? {} : { units: props.units })}
          createRevision={props.createRevision}
          source={{ sheetName: asked.name, sheet: asked.raw }}
          {...(props.save === undefined ? {} : { save: props.save })}
          workbookId={props.workbookId}
          {...(props.onSaveLock === undefined ? {} : { onSaveLock: props.onSaveLock })}
          onChecking={(on) => {
            setChecking(on);
            props.onChecking(on);
          }}
          onRecord={(next) => {
            props.onRecord(next, asked.date);
          }}
        />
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
        {countOf(props.ledger.snapshots.length, "statement")}, latest {formatDateLong(latest.date)}.{" "}
        {saveText.notConnected}
      </p>
      <table class="data-table">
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
                  <span class="table-note">{holding.status === "closed" ? "Closed" : "Active"}</span>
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
