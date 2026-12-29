import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import type { MoneyCorrection } from "../../../../../core/statements/statement-change";
import { formatDateLong, type IsoDate } from "../../../../../core/values/iso-date";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { countOf } from "../../../presentation/count-text";
import { Amount } from "../../../presentation/privacy/privacy";
import { SaveOutcome } from "../../../presentation/save-outcome";
import { saveText } from "../../../presentation/save-text";
import { useStatementChange } from "../../../presentation/use-statement-change";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";
import { DetailDialog } from "../../../shared/controls/dialog/detail-dialog";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { RowLink } from "../../../shared/controls/row-link";
import { SelectField } from "../../../shared/controls/select-field";
import { EmptyNote } from "../../../shared/ui/empty-note";
import { Icon } from "../../../shared/ui/icons";
import { ShowWhen } from "../../../shared/ui/show-when";
import { historyRow } from "../model/history/history-row";
import type { OverviewFund } from "../model/overview-model";
import type { Corrections } from "./corrections";
import { FixForm } from "./fix-panel";
import { type ListedStatement, StatementList } from "./statement-list";
import { useSplitLists } from "./use-split-lists";

/** How many of a year's newest statements show until all are asked for. */
const SHOWN = 12;

interface HistoryProps {
  readonly fund: OverviewFund;
  readonly dates: readonly IsoDate[];
  readonly corrections?: Corrections | undefined;
}

/**
 * A fund's Statement history: one year at a time, newest first, and, where the history can be changed, the way to
 * correct the money recorded on one statement.
 */
export function StatementHistory(props: HistoryProps): JSX.Element {
  const rows = props.dates
    .map((date, index) => historyRow(props.fund, date, index))
    .filter((row) => row.value !== null)
    .reverse();
  if (rows.length === 0)
    return (
      <Card as="section" class="cell-12 fund-history" title="Statement history" titleId="fund-history-heading">
        <EmptyNote icon="calendar">This fund has no statements yet.</EmptyNote>
        <RowLink href="#months">Compare all statements month by month</RowLink>
      </Card>
    );
  // Keyed by what can be changed, so a history opened in another spreadsheet starts with nothing picked.
  return <History key={props.corrections?.workbookId ?? ""} {...props} rows={rows} />;
}

function History(
  props: HistoryProps & {
    readonly rows: readonly ReturnType<typeof historyRow>[];
  },
): JSX.Element {
  const { fund, corrections } = props;
  const listed = listedStatements(props.rows, fund, corrections);
  const years = [...new Set(listed.map((row) => row.date.slice(0, 4)))];
  const [chosen, setYear] = useState<string | null>(null);
  const year = chosen !== null && years.includes(chosen) ? chosen : (years[0] ?? "");
  const [whole, setWhole] = useState(false);
  const inYear = listed.filter((row) => row.date.startsWith(year));
  const shown = whole ? inYear : inYear.slice(0, SHOWN);
  // A long list reads in two halves where there is room, so a date and its figures stay close together.
  const half = Math.ceil(shown.length / 2);
  const parts = shown.length > 6 ? [shown.slice(0, half), shown.slice(half)] : [shown];
  const columns = useRef<HTMLDivElement>(null);
  useSplitLists(columns, `${year} ${String(parts.length)}`);
  const fix = useFixing(corrections);

  return (
    <Card
      as="section"
      class="cell-12 fund-history"
      title="Statement history"
      titleId="fund-history-heading"
      subtitle={
        <>
          {shown.length < inYear.length
            ? `${String(shown.length)} of ${String(inYear.length)} statements`
            : countOf(inYear.length, "statement")}{" "}
          in {year} · newest first
        </>
      }
      controls={
        <div class="history-tools">
          <SelectField
            label="Year"
            labelHidden
            class="history-year"
            value={year}
            onChange={(next) => {
              setYear(next);
              setWhole(false);
              fix.settle();
            }}
          >
            {years.map((each) => (
              <option key={each} value={each}>
                {each}
              </option>
            ))}
          </SelectField>
          {corrections !== undefined && listed.some((row) => row.holding !== undefined) && (
            <Button class="history-fix" aria-pressed={fix.picking} disabled={fix.locked} onClick={fix.toggle}>
              {!fix.picking && <Icon name="pencil" size={16} />}
              {fix.picking ? "Cancel" : "Fix a mistake"}
            </Button>
          )}
        </div>
      }
    >
      <ShowWhen value={fix.picking}>
        {() => (
          <LiveStatus as="div">
            <div class="history-guide">
              <strong>Pick the statement that is wrong</strong>
              <span>You can fix the money you put in or took out. Values come from your bank.</span>
            </div>
          </LiveStatus>
        )}
      </ShowWhen>
      <ShowWhen value={fix.saved}>
        {(saved) => (
          <Notice
            tone="success"
            role="status"
            title={saved.title}
            action={
              saved.canPutBack ? (
                <Button disabled={fix.saving || fix.locked} onClick={fix.putBack}>
                  Put it back
                </Button>
              ) : undefined
            }
          >
            <p>
              {fund.status === "closed" ? "Total invested" : "Net invested"} in this fund is now{" "}
              <Amount
                cents={(fund.status === "closed" ? fund.latest?.totalInvested : fund.latest?.netInvested) ?? ZERO_CENTS}
              />
              .
            </p>
          </Notice>
        )}
      </ShowWhen>
      {!fix.open && <LiveStatus as="div">{fix.outcome}</LiveStatus>}
      <div class="statement-columns" ref={columns} style={columnWidths(inYear)}>
        {parts.map((part, index) => (
          <StatementList
            key={index}
            rows={part}
            continued={index > 0}
            picking={fix.picking}
            changedFrom={fix.changedFrom}
            onPick={fix.pick}
            label={`${fund.name} statement values${parts.length > 1 ? `, part ${String(index + 1)}` : ""}`}
          />
        ))}
      </div>
      <div class="history-foot">
        {inYear.length > SHOWN && (
          <Button
            aria-expanded={whole}
            onClick={() => {
              setWhole(!whole);
            }}
          >
            {whole ? "Show the newest only" : `Show all of ${year}`}
          </Button>
        )}
        <RowLink href="#months">Compare all statements month by month</RowLink>
      </div>
      {corrections !== undefined && (
        <DetailDialog
          id="fix-statement"
          open={fix.open}
          onClose={fix.closed}
          opener={fix.opener}
          title={fix.date === null ? "Fix a statement" : `Fix ${formatDateLong(fix.date)}`}
        >
          {fix.date !== null && (
            <FixForm
              key={fix.date}
              corrections={corrections}
              fund={fund}
              date={fix.date}
              saving={fix.saving}
              locked={fix.locked}
              outcome={<LiveStatus as="div">{fix.outcome}</LiveStatus>}
              onSave={fix.save}
              onCancel={fix.close}
            />
          )}
        </DetailDialog>
      )}
    </Card>
  );
}

/** Each statement with what the list says about it. The very first one holds opening balances, so it is not offered. */
function listedStatements(
  rows: readonly ReturnType<typeof historyRow>[],
  fund: OverviewFund,
  corrections: Corrections | undefined,
): readonly ListedStatement[] {
  const saved = new Map(corrections?.ledger.snapshots.slice(1).map((snapshot) => [snapshot.date, snapshot]) ?? []);
  return rows.map((row, index) => {
    const older = rows[index + 1];
    return {
      ...row,
      moved: older !== undefined && older.netInvested !== row.netInvested,
      holding: saved.get(row.date)?.holdings[fund.isin],
    };
  });
}

/** Both halves take the same column widths, from the longest figure of the year, so they line up as one list. */
function columnWidths(rows: readonly ListedStatement[]): string {
  const digits = (cents: number | null): number => (cents === null ? 0 : Math.abs(cents).toString().length);
  const longest = (of: (row: ListedStatement) => number | null): number =>
    Math.max(0, ...rows.map((row) => digits(of(row))));
  // Room for the separators, the decimals and the currency sign beside the digits.
  return `--history-value: ${String(longest((row) => row.value) + 4)}ch; --history-net: ${String(longest((row) => row.netInvested) + 4)}ch`;
}

/** The picking, the panel and the save of one correction, and the word on how it went. */
function useFixing(corrections: Corrections | undefined) {
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState<IsoDate | null>(null);
  const [open, setOpen] = useState(false);
  const [fixed, setFixed] = useState<IsoDate | null>(null);
  const sent = useRef<IsoDate | null>(null);
  const row = useRef<HTMLElement | null>(null);
  const { change, clear, saving, locked, checking, answer, checkChange } = useStatementChange({
    ledger: corrections?.ledger ?? { revision: "", funds: [], snapshots: [] },
    save: corrections?.save ?? NOTHING_TO_SAVE,
    workbookId: corrections?.workbookId,
    onRecord: () => {
      setFixed(sent.current);
      setPicking(false);
      setOpen(false);
    },
    onLock: corrections?.onLock,
  });
  const [title, text] =
    answer === null
      ? ["", ""]
      : answer.status === "not-recorded" || answer.status === "cannot-tell"
        ? [saveText.statement.checkedTitle[answer.status], saveText.statement.checked(answer)]
        : [saveText.statement.title[answer.status], saveText.statement.text(answer)];
  const messages = answer !== null && answer.status === "rejected" ? answer.messages : [];
  const takenBack = corrections?.takenBack ?? null;
  const settle = (): void => {
    setFixed(null);
    clear();
  };

  return {
    picking,
    date,
    open,
    saving,
    locked,
    changedFrom: fixed,
    saved:
      fixed === null
        ? null
        : {
            title: "Fixed and saved",
            canPutBack: takenBack !== null && takenBack.date === fixed,
          },
    outcome: (
      <SaveOutcome
        level={3}
        outcome={
          answer === null
            ? null
            : {
                answer,
                title,
                words: (
                  <>
                    <p>{text}</p>
                    {messages.map((message) => (
                      <p key={message}>{message}</p>
                    ))}
                  </>
                ),
              }
        }
        check={{ onCheck: checkChange, checking }}
      />
    ),
    settle,
    toggle: (): void => {
      settle();
      setPicking(!picking);
    },
    pick: (picked: IsoDate, from: HTMLElement): void => {
      clear();
      row.current = from;
      setDate(picked);
      setOpen(true);
    },
    close: (): void => {
      setOpen(false);
    },
    closed: (): void => {
      setOpen(false);
      setDate(null);
    },
    /** Focus goes back to the row, or to the card's button once the rows are only read again. */
    opener: (): HTMLElement | null =>
      row.current?.isConnected === true ? row.current : document.querySelector<HTMLElement>(".history-fix"),
    save: (correction: MoneyCorrection): void => {
      if (date === null) return;
      sent.current = date;
      setFixed(null);
      void change({ kind: "amend", of: date, ...correction });
    },
    putBack: (): void => {
      sent.current = null;
      void change({ kind: "undo" });
    },
  };
}

/** Where nothing can be changed, nothing is ever sent: the button that would is not drawn. */
const NOTHING_TO_SAVE: Corrections["save"] = {
  newCommandId: () => "",
} as unknown as Corrections["save"];
