import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type {
  ExcelHistoryEntry,
  HistoryRow,
  SetAsideFile,
  planExcelHistory,
} from "../../../../applications/import/excel-history";
import { formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { Button } from "../../shared/controls/actions/button";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { FilePicker } from "../../shared/controls/file-picker";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { StatusTag, type StatusTone } from "../../shared/controls/status-tag";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { SheetProblems } from "./import-statement";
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
  | { readonly kind: "aside"; readonly id: string; readonly file: SetAsideFile };

const summaryId = (id: string): string => `history-line-${id}`;

/** What stands on a statement's line: its day, once that is certain. */
function dayOf(row: HistoryRow): string {
  const date = parseIsoDate(row.entry.date);
  return date === null || (row.state === "needs" && row.why === "date") ? "Date to confirm" : formatDateLong(date);
}

/** Every statement found, by date, each with where it stands. What waits for the person opens at its own place. */
export function ExcelDatesStep(props: {
  readonly rows: readonly HistoryRow[];
  readonly setAside: readonly SetAsideFile[];
  readonly plan: ReturnType<typeof planExcelHistory>;
  readonly change: (id: string, patch: Partial<ExcelHistoryEntry>) => void;
  /** Takes another file in the place of one that cannot be used. Left out where no file can be read. */
  readonly onReplace?: ((id: string, file: File) => void) | undefined;
  readonly reading: boolean;
  readonly begin: () => void;
}): JSX.Element {
  const { rows, plan, reading } = props;
  const focusAfterRender = useFocusAfterRender();
  const items: readonly Item[] = [
    ...rows.map((row): Item => ({ kind: "statement", id: row.entry.id, row })),
    ...props.setAside.map((file): Item => ({ kind: "aside", id: file.id, file })),
  ];
  const list = useRef<HTMLUListElement>(null);
  const shown = useChangingRows(list, items, (item) => item.id);
  const ready = rows.filter((row) => row.state === "ready").length;
  const waiting = rows.filter((row) => row.state === "needs").length;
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
        onChoose={([file]) => {
          props.onReplace?.(id, file);
        }}
      />
    );

  /** An answer closes its row, so the focus goes to the row's own line, wherever that now stands. */
  function answer(id: string, patch: Partial<ExcelHistoryEntry>): void {
    props.change(id, patch);
    focusAfterRender(() => document.getElementById(summaryId(id))?.closest("summary"));
  }

  return (
    <>
      <LiveStatus class="hint" quietAtFirst>
        {waiting > 0
          ? `${String(ready)} of ${countOf(ready + waiting, "statement")} ready. ${countOf(waiting, "needs you", "need you")}.`
          : ready > 0
            ? `${countOf(ready, "statement")} ready. Nothing is saved until you confirm at the end.`
            : "No statement here can be added."}
      </LiveStatus>
      <ul class="history-list" ref={list}>
        {shown.map(({ item, leaving }) => (
          <li key={item.id} inert={leaving}>
            {item.kind === "aside" ? (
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
                        : `${item.row.entry.fileName}${item.row.entry.sheet.outcome.ok ? ` · ${countOf(item.row.entry.sheet.outcome.statement.funds.length, "fund")}` : ""}`
                    }
                    tone={STATE[item.row.state][0]}
                    word={STATE[item.row.state][1]}
                  />
                }
              >
                <RowAnswer row={item.row} disabled={reading} answer={answer} picker={picker} />
              </InlineDisclosure>
            )}
          </li>
        ))}
      </ul>
      <div class="step-actions">
        <Button level="primary" disabled={!plan.ok || reading} onClick={props.begin}>
          Continue
        </Button>
      </div>
    </>
  );
}

function Line(props: {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: StatusTone;
  readonly word: string;
}): JSX.Element {
  return (
    <span class="history-line" id={summaryId(props.id)}>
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
}): JSX.Element {
  const { row, disabled, answer } = props;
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
        </>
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
