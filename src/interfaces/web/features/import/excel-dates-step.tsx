import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type {
  ExcelHistoryEntry,
  HistoryRow,
  SetAsideFile,
  planExcelHistory,
} from "../../../../applications/import/excel-history";
import type { MissingMonths } from "../../../../applications/import/missing-months";
import { type IsoDate, formatDateLong, formatMonthYear, parseIsoDate } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { Button } from "../../shared/controls/actions/button";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { FilePicker } from "../../shared/controls/file-picker";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { StatusTag, type StatusTone } from "../../shared/controls/status-tag";
import { useToldBusy } from "../../shared/hooks/told-wait";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { SheetProblems } from "./import-statement";
import { AddMore } from "./history/add-more";
import { DayVersions } from "./history/day-versions";
import { useChangingRows } from "./steps/changing-rows";
import { StatementDay } from "./steps/statement-day";
import "./styles/history-list.css";

const STATE: Readonly<Record<HistoryRow["state"], readonly [tone: StatusTone, word: string]>> = {
  ready: ["done", "Ready"],
  needs: ["review", "Needs you"],
  out: ["quiet", "Left out"],
};

type Item =
  | { readonly kind: "statement"; readonly id: string; readonly row: HistoryRow }
  | { readonly kind: "gap"; readonly id: string; readonly gap: MissingMonths }
  | { readonly kind: "aside"; readonly id: string; readonly file: SetAsideFile };

const summaryId = (id: string): string => `history-line-${id}`;

/** What stands on a statement's line: its day, once that is certain. */
function dayOf(row: HistoryRow): string {
  const date = parseIsoDate(row.entry.date);
  return date === null || (row.state === "needs" && row.why === "date") ? "Date to confirm" : formatDateLong(date);
}

/** Where a statement came from, and how many funds it lists. */
function sourceOf({ fileName, sheet }: ExcelHistoryEntry): string {
  return `${fileName}${sheet.outcome.ok ? ` · ${countOf(sheet.outcome.statement.funds.length, "fund")}` : ""}`;
}

/** Where a row stands among the others: at its day, as far as that is known. */
const placeOf = ({ entry }: HistoryRow): string => entry.doubt?.suggested ?? (entry.date === "" ? "9999" : entry.date);

function monthsOf({ from, to }: MissingMonths): string {
  return monthsBetween(from, to);
}

/** "January to March 2026": the year is said once where it is the same. */
function monthsBetween(first: IsoDate, last: IsoDate): string {
  const [from, to] = [formatMonthYear(first), formatMonthYear(last)];
  if (from === to) return from;
  return first.slice(0, 4) === last.slice(0, 4) ? `${from.split(" ")[0] ?? from} to ${to}` : `${from} to ${to}`;
}

/** The months the ready statements are from, for the line above the list. */
function spanOf(rows: readonly HistoryRow[]): string {
  const days = rows.flatMap((row) => (row.state === "ready" ? [row.date] : [])).toSorted();
  const [first, last] = [days[0], days.at(-1)];
  return first === undefined || last === undefined ? "" : `, ${monthsBetween(first, last)}`;
}

/**
 * Every statement found, by date, each with where it stands, and the months between them that have none (FD-041). What
 * waits for the person opens at its own place.
 */
export function ExcelDatesStep(props: {
  readonly rows: readonly HistoryRow[];
  readonly setAside: readonly SetAsideFile[];
  readonly gaps: readonly MissingMonths[];
  readonly plan: ReturnType<typeof planExcelHistory>;
  readonly change: (id: string, patch: Partial<ExcelHistoryEntry>) => void;
  /** Takes another file in the place of one that cannot be used. Left out where no file can be read. */
  readonly onReplace?: ((id: string, file: File) => void) | undefined;
  /** Adds more bank files to the list. */
  readonly onFiles?: ((files: readonly File[]) => void) | undefined;
  /** Opens the form for a month, on a day, for a typed one that changes, or in the place of a file. */
  readonly onType?: ((start: { readonly day: string; readonly of?: string }) => void) | undefined;
  readonly reading: boolean;
  readonly begin: () => void;
}): JSX.Element {
  const { rows, plan } = props;
  // A file is read in a few hundredths of a second. The buttons only look off when it takes longer, and answer to nothing
  // meanwhile.
  const reading = useToldBusy(props.reading);
  const unlessReading =
    <Given extends readonly unknown[]>(act: (...given: Given) => void) =>
    (...given: Given): void => {
      if (!props.reading) act(...given);
    };
  const onType = props.onType === undefined ? undefined : unlessReading(props.onType);
  const focusAfterRender = useFocusAfterRender();
  const items: readonly Item[] = [
    ...[
      ...rows.map((row) => ({ at: placeOf(row), item: { kind: "statement", id: row.entry.id, row } as const })),
      ...props.gaps.map((gap) => ({ at: gap.from, item: { kind: "gap", id: `gap-${gap.from}`, gap } as const })),
    ]
      .toSorted((one, other) => one.at.localeCompare(other.at))
      .map(({ item }): Item => item),
    ...props.setAside.map((file): Item => ({ kind: "aside", id: file.id, file })),
  ];
  const list = useRef<HTMLUListElement>(null);
  const shown = useChangingRows(list, items, (item) => item.id);
  const ready = rows.filter((row) => row.state === "ready").length;
  const waiting = rows.filter((row) => row.state === "needs").length;
  const empty = rows.length + props.setAside.length === 0;
  const firstWaiting = rows.find((row) => row.state === "needs")?.entry.id;
  const picker = (id: string, label: string, level: "primary" | "secondary"): JSX.Element | null =>
    props.onReplace === undefined ? null : (
      <FilePicker
        id={`history-file-${id}`}
        look="button"
        level={level}
        kind="excel"
        label={label}
        disabled={reading}
        onChoose={unlessReading(([file]: readonly [File, ...File[]]) => {
          props.onReplace?.(id, file);
        })}
      />
    );

  /** An answer closes its row, so the focus goes to the row's own line, wherever that now stands. */
  function answer(id: string, patch: Partial<ExcelHistoryEntry>): void {
    if (props.reading) return;
    props.change(id, patch);
    focusAfterRender(() => document.getElementById(summaryId(id))?.closest("summary"));
  }

  /** Goes on, or to the first statement that waits for the person. */
  function goOn(): void {
    if (plan.ok) props.begin();
    else if (firstWaiting !== undefined)
      focusAfterRender(() => document.getElementById(summaryId(firstWaiting))?.closest("summary"));
  }

  return (
    <>
      <LiveStatus class="hint" quietAtFirst>
        {waiting > 0
          ? `${String(ready)} of ${countOf(ready + waiting, "statement")} ready. ${countOf(waiting, "needs you", "need you")}.`
          : ready > 0
            ? `${countOf(ready, "statement is", "statements are")} ready${spanOf(rows)}.`
            : empty
              ? "Start with what you have, in any order. You can use both ways."
              : "No statement here can be added."}
      </LiveStatus>
      <ul class="history-list" ref={list}>
        {shown.map(({ item, leaving }) => (
          <li key={item.id} inert={leaving}>
            {item.kind === "gap" ? (
              <InlineDisclosure
                summary={
                  <Line
                    id={item.id}
                    title={monthsOf(item.gap)}
                    detail="Between two statements"
                    tone="quiet"
                    word="No statement"
                    quiet
                  />
                }
              >
                <div class="history-answer">
                  <p>You can go on without it, and add it later.</p>
                  {onType !== undefined && (
                    <Button
                      disabled={reading}
                      onClick={() => {
                        onType({ day: item.gap.from });
                      }}
                    >
                      {item.gap.from === item.gap.to ? "Type this month" : `Type ${formatMonthYear(item.gap.from)}`}
                    </Button>
                  )}
                </div>
              </InlineDisclosure>
            ) : item.kind === "aside" ? (
              <InlineDisclosure
                summary={
                  <Line
                    id={item.id}
                    title={item.file.fileName}
                    detail={item.file.message}
                    tone="quiet"
                    word="Left out"
                  />
                }
              >
                <div class="history-answer">
                  <p>The other files are not affected.</p>
                  {picker(item.id, "Choose another file", "secondary")}
                </div>
              </InlineDisclosure>
            ) : (
              <InlineDisclosure
                open={item.id === firstWaiting}
                summary={
                  <Line
                    id={item.id}
                    title={dayOf(item.row)}
                    detail={
                      item.row.state === "out"
                        ? `${item.row.entry.fileName}. ${item.row.message}`
                        : sourceOf(item.row.entry)
                    }
                    tone={STATE[item.row.state][0]}
                    word={STATE[item.row.state][1]}
                  />
                }
              >
                <RowAnswer row={item.row} disabled={reading} answer={answer} picker={picker} onType={onType} />
              </InlineDisclosure>
            )}
          </li>
        ))}
      </ul>
      {(props.onFiles !== undefined || onType !== undefined) && (
        <AddMore
          first={empty}
          disabled={reading}
          onFiles={props.onFiles === undefined ? undefined : unlessReading(props.onFiles)}
          onType={
            onType === undefined
              ? undefined
              : () => {
                  onType({ day: "" });
                }
          }
        />
      )}
      {!empty && (
        <div class="step-actions">
          <Button
            level="primary"
            disabled={(!plan.ok && firstWaiting === undefined) || reading}
            onClick={unlessReading(goOn)}
          >
            Continue
          </Button>
        </div>
      )}
    </>
  );
}

function Line(props: {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: StatusTone;
  readonly word: string;
  /** Nothing stands here, so its name is quieter than those of the statements around it. */
  readonly quiet?: boolean;
}): JSX.Element {
  return (
    <span class="history-line" id={summaryId(props.id)} data-quiet={props.quiet}>
      <span class="history-words">
        <span class="history-day">{props.title}</span>
        <span class="history-file">{props.detail}</span>
      </span>
      <StatusTag tone={props.tone}>{props.word}</StatusTag>
    </span>
  );
}

/** What can be done about one statement: the answer it waits for first, then what is always possible. */
function RowAnswer(props: {
  readonly row: HistoryRow;
  readonly disabled: boolean;
  readonly answer: (id: string, patch: Partial<ExcelHistoryEntry>) => void;
  readonly picker: (id: string, label: string, level: "primary" | "secondary") => JSX.Element | null;
  readonly onType: ((start: { readonly day: string; readonly of?: string }) => void) | undefined;
}): JSX.Element {
  const { row, disabled, answer, onType } = props;
  const { entry } = row;
  const { outcome } = entry.sheet;
  if (row.state === "out" && row.why === "person")
    return (
      <div class="history-answer">
        <Button
          disabled={disabled}
          onClick={() => {
            answer(entry.id, { selected: true });
          }}
        >
          Use it after all
        </Button>
      </div>
    );
  const type = (label: string): JSX.Element | null =>
    onType === undefined ? null : (
      <Button
        disabled={disabled}
        onClick={() => {
          onType({ day: entry.date, of: entry.id });
        }}
      >
        {label}
      </Button>
    );
  if (row.state === "needs" && row.why === "clash" && row.other?.date === entry.date)
    return (
      <div class="history-answer">
        <DayVersions
          entry={entry}
          other={row.other}
          title={row.title}
          disabled={disabled}
          onLeaveOut={(id) => {
            answer(id, { selected: false });
          }}
        />
      </div>
    );
  const question =
    row.state === "needs" && row.why !== "sheet" ? { title: row.title, message: row.message } : undefined;
  return (
    <div class="history-answer">
      {row.state === "needs" && row.why === "sheet" ? (
        <>
          <Notice tone="warning" role="static" level={4} title={row.title}>
            {!outcome.ok && <SheetProblems issues={outcome.issues} />}
            <p>{row.message}</p>
          </Notice>
          {props.picker(entry.id, "Choose the bank's file", "primary")}
          {type("Type this month")}
        </>
      ) : entry.typed !== undefined && question === undefined ? (
        type("Change the values")
      ) : (
        <StatementDay
          // A new question starts from its own proposal.
          key={`${entry.date} ${entry.doubt?.reason ?? ""}`}
          id={`batch-date-${entry.id}`}
          question={question}
          proposed={entry.doubt?.suggested ?? entry.date}
          disabled={disabled}
          onDay={(date) => {
            answer(entry.id, { date, doubt: null, dayGiven: true });
          }}
        />
      )}
      {row.state === "needs" && row.why === "copy" && (
        <Button
          disabled={disabled}
          onClick={() => {
            answer(entry.id, { keptBoth: true });
          }}
        >
          Both days are right
        </Button>
      )}
      {(row.state !== "out" || row.why !== "copy") && (
        <Button
          disabled={disabled}
          onClick={() => {
            answer(entry.id, { selected: false });
          }}
        >
          Leave it out
        </Button>
      )}
    </div>
  );
}
