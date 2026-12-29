import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { countOf } from "../../../presentation/count-text";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";
import { RowLink } from "../../../shared/controls/row-link";
import { SelectField } from "../../../shared/controls/select-field";
import { EmptyNote } from "../../../shared/ui/empty-note";
import { historyRow } from "../model/history/history-row";
import type { OverviewFund } from "../model/overview-model";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { FixButton, FixGuide } from "../../../presentation/statement-fix/fix-start";
import { takenOffText } from "../../../presentation/statement-fix/taken-off-text";
import type { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { type ListedStatement, StatementList } from "./statement-list";
import { useSplitLists } from "./use-split-lists";

/** How many of a year's newest statements show until all are asked for. */
const SHOWN = 12;

interface HistoryProps {
  readonly fund: OverviewFund;
  readonly dates: readonly IsoDate[];
  readonly corrections?: Corrections | undefined;
  /** The page's own picking and saving, held above so its answer outlasts a fund or a history that is gone. */
  readonly fix: ReturnType<typeof useFixing>;
}

/** What a fund's page says of the statement it just deleted, or that the fund was just taken off. */
export function goneSentence(fix: ReturnType<typeof useFixing>): string {
  const takenOff = takenOffText(fix, "This fund");
  if (takenOff !== null) return `${takenOff} `;
  if (fix.deleted === null) return "";
  const all = fix.deletedFunds > 1 ? " for all funds" : "";
  return `The statement of ${formatDateLong(fix.deleted)} is deleted${all}. `;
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
        {props.corrections !== undefined && (
          <FixResult fix={props.fix} putBack>
            {goneSentence(props.fix)}
          </FixResult>
        )}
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
  const { fund, corrections, fix } = props;
  const listed = listedStatements(props.rows, fund, corrections);
  const years = [...new Set(listed.map((row) => row.date.slice(0, 4)))];
  const [chosen, setYear] = useState<string | null>(null);
  const year = chosen !== null && years.includes(chosen) ? chosen : (years[0] ?? "");
  const [whole, setWhole] = useState(false);
  /** The change whose rows have been marked: a longer or shorter list does not mark them again. */
  const [marked, setMarked] = useState<string | null>(null);
  useEffect(() => {
    if (fix.changedFrom === null) setMarked(null);
  }, [fix.changedFrom]);
  const inYear = listed.filter((row) => row.date.startsWith(year));
  const shown = whole ? inYear : inYear.slice(0, SHOWN);
  // A long list reads in two halves where there is room, so a date and its figures stay close together.
  const half = Math.ceil(shown.length / 2);
  const parts = shown.length > 6 ? [shown.slice(0, half), shown.slice(half)] : [shown];
  const columns = useRef<HTMLDivElement>(null);
  useSplitLists(columns, `${year} ${String(parts.length)}`);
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
            <FixButton picking={fix.picking} disabled={fix.locked} onClick={fix.toggle} />
          )}
        </div>
      }
    >
      <FixGuide picking={fix.picking} />
      <FixResult fix={fix} putBack>
        {goneSentence(fix)}
        {fund.status === "closed" ? "Total invested" : "Net invested"} in this fund is now{" "}
        <Amount
          cents={(fund.status === "closed" ? fund.latest?.totalInvested : fund.latest?.netInvested) ?? ZERO_CENTS}
        />
        .
      </FixResult>
      <div class="statement-columns" ref={columns} {...figureRoom(inYear)}>
        {parts.map((part, index) => (
          <StatementList
            key={index}
            rows={part}
            continued={index > 0}
            picking={fix.picking}
            changedFrom={marked === fix.changedFrom ? null : fix.changedFrom}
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
              setMarked(fix.changedFrom);
              setWhole(!whole);
            }}
          >
            {whole ? "Show the newest only" : `Show all of ${year}`}
          </Button>
        )}
        <RowLink href="#months">Compare all statements month by month</RowLink>
      </div>
    </Card>
  );
}

/** Each statement with what the list says about it, and the ones that can be picked. */
function listedStatements(
  rows: readonly ReturnType<typeof historyRow>[],
  fund: OverviewFund,
  corrections: Corrections | undefined,
): readonly ListedStatement[] {
  const saved = new Map(corrections?.ledger.snapshots.map((snapshot) => [snapshot.date, snapshot]) ?? []);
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
function figureRoom(rows: readonly ListedStatement[]): {
  readonly style: string;
  readonly "data-figures": "usual" | "long" | "longest";
} {
  const digits = (cents: number | null): number => (cents === null ? 0 : Math.abs(cents).toString().length);
  const longest = (of: (row: ListedStatement) => number | null): number =>
    Math.max(0, ...rows.map((row) => digits(of(row))));
  // Room for the separators, the decimals and the currency sign beside the digits.
  const value = longest((row) => row.value);
  const net = longest((row) => row.netInvested);
  const most = Math.max(value, net);
  return {
    style: `--history-value: ${String(value + 4)}ch; --history-net: ${String(net + 4)}ch`,
    // Hundreds of thousands have eight digits with their cents. The rows step to two lines sooner for them.
    "data-figures": most > 8 ? "longest" : most === 8 ? "long" : "usual",
  };
}
