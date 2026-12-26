import type { RefObject } from "preact";
import { flushSync } from "preact/compat";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ExpenseConflict } from "../../../../applications/session/expense-model";
import { formatDateLong, type IsoDate } from "../../../../core/values/iso-date";
import {
  EMPTY_EXPENSE_AMOUNTS,
  EXPENSE_REQUIRED_INDICES,
  adjacentWorkday,
  expenseDayKind,
  expenseEntryStatus,
  isWorkday,
  shiftDate,
  sumExpenseAmounts,
  sumExpenseDays,
  weekDates,
  type ExpenseAmounts,
  type ExpenseCommand,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { useLeaveGuard } from "../../shared/hooks/use-leave-guard";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { glideTo } from "../../shared/hooks/glide-to";
import {
  EMPTY_EXPENSE_DRAFT,
  expenseDraftChanged,
  expenseDraftFor,
  expenseCorrectionIndices,
  parseExpenseDraft,
  type ExpenseDraft,
} from "./expense-draft";
import { expenseReportFor } from "./expense-reports";
import { weekdayLabel } from "./expense-format";
import type { Editor, ExpensesViewProps, SaveRequest } from "./expense-types";
import { saveText } from "../../presentation/save-text";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";

/** How many of the newest recorded days the record card shows; the rest open in its panel of all days. */
const RECORD_RECENT_DAYS = 6;

function editorFor(date: IsoDate, days: readonly ExpenseDay[]): Editor {
  const day = days.find((entry) => entry.date === date);
  return {
    date,
    original: day?.amounts ?? EMPTY_EXPENSE_AMOUNTS,
    revision: day?.revision ?? null,
    draft: day === undefined ? EMPTY_EXPENSE_DRAFT : expenseDraftFor(day.amounts),
    resolving: false,
  };
}

/**
 * Focus for a notice that waits for an answer, and the page to it where it opens out of view. While its room opens its
 * heading is still drawn above its place, so the room, which grows downward from where it stands, says where it will be.
 */
function useNoticeFocus(stage: string | null): RefObject<HTMLHeadingElement | null> {
  const heading = useStageFocus<HTMLHeadingElement>(stage);
  useEffect(() => {
    const room = heading.current?.closest(".presence") ?? null;
    if (stage === null || room === null) return;
    const { top } = room.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * 0.8) glideTo(room);
  }, [stage]);
  return heading;
}

/** The state, derived figures and actions of the expenses screen. The sections only draw what this returns. */
export function useExpenseEditor(props: ExpensesViewProps) {
  const hidden = usePrivacy();
  const [editor, setEditor] = useState(() => editorFor(props.today, props.days));
  const [week, setWeek] = useState(props.today);
  const [year, setYear] = useState(Number(props.today.slice(0, 4)));
  const [policy, setPolicy] = useState<"completed-periods" | "typical-periods">("completed-periods");
  const { busy, run } = usePendingAction();
  // `saved` belongs to the words that say so and to the day they are about: the next thing said ends it.
  const [{ words: feedback, saved }, setAnswer] = useState({ words: "", saved: false });
  const setFeedback = (words: string): void => {
    setAnswer({ words, saved: false });
  };
  const [pending, setPending] = useState<SaveRequest | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [destination, setDestination] = useState<IsoDate | null>(null);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [month, setMonth] = useState("");
  const editorElement = useRef<HTMLElement>(null);
  const parsed = parseExpenseDraft(editor.draft);
  const correctionIndices = expenseCorrectionIndices(parsed.amounts, editor.original);
  const needsCorrection = editor.resolving || correctionIndices.length > 0;
  const entryStatus = expenseEntryStatus(parsed.amounts);
  const filled = entryStatus.filled;
  const missingRequired = entryStatus.missingRequired.length;
  const requiredEntered = EXPENSE_REQUIRED_INDICES.filter((index) => parsed.amounts[index] !== null).length;
  const dirty = editor.resolving || expenseDraftChanged(editor.draft, editor.original);
  const waiting = pending !== null || props.pending === true;
  const locked = dirty || busy || waiting;
  const demo = props.mode === "signed-out";
  // The readable tab is written after the save was confirmed, so what became of it is said here later. It takes the
  // place of the words that said Saved, or of silence on another day, and never of a draft, a doubt or an answer.
  const viewNote =
    props.viewBehind === true && props.ready && !locked && (saved || feedback === "")
      ? saveText.expense.viewBehind
      : null;
  const conflicts = props.conflicts ?? [];
  const report = expenseReportFor(props.days, year, props.today, policy);
  const yearConflicts = conflicts.filter((conflict) => Number(conflict.date.slice(0, 4)) === year);
  const reportReady = props.ready && yearConflicts.length === 0;
  const editorDay = props.days.find((day) => day.date === editor.date);
  const selectedConflict = conflicts.find((conflict) => conflict.date === editor.date);
  const earlierVersions = (props.history ?? [])
    .filter((command) => command.date === editor.date && command.id !== editorDay?.revision)
    .toReversed();
  const selectedKind = expenseDayKind(editorDay, editor.date, props.today, report.startDate);
  const dates = weekDates(week);
  const weekDays = props.days.filter((day) => dates.includes(day.date) && day.date <= props.today);
  const weekHasConflict = conflicts.some((conflict) => dates.includes(conflict.date));
  const weekTotal = sumExpenseDays(weekDays);
  const weekPartial = weekDays.filter((day) => expenseEntryStatus(day.amounts).partial).length;
  // Both lists read every recorded day, and typing an amount changes neither.
  const years = useMemo(
    () =>
      [
        ...new Set([
          Number(props.today.slice(0, 4)),
          year,
          ...props.days.map((day) => Number(day.date.slice(0, 4))),
          ...(props.conflicts ?? []).map((conflict) => Number(conflict.date.slice(0, 4))),
        ]),
      ].sort((a, b) => b - a),
    [props.today, year, props.days, props.conflicts],
  );
  const matchingDays = useMemo(
    () =>
      props.days
        .filter(
          (day) =>
            Number(day.date.slice(0, 4)) === year &&
            (month === "" || day.date.slice(5, 7) === month) &&
            (!reviewOnly || expenseEntryStatus(day.amounts).partial),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [props.days, year, month, reviewOnly],
  );
  const displayedDays = matchingDays.slice(0, RECORD_RECENT_DAYS);
  const total = parsed.invalid.length === 0 ? sumExpenseAmounts(parsed.amounts) : null;
  const cannotSave =
    hidden ||
    !props.ready ||
    !dirty ||
    busy ||
    waiting ||
    !isWorkday(editor.date) ||
    editor.date > props.today ||
    parsed.invalid.length > 0 ||
    total === null;

  useEffect(() => {
    props.onDirtyChange?.(locked);
    return () => props.onDirtyChange?.(false);
  }, [locked, props.onDirtyChange]);

  useEffect(() => {
    // Effects run after paint: never let a refresh overwrite a resolution or draft started since this render.
    if (!locked)
      setEditor((current) =>
        current.resolving || expenseDraftChanged(current.draft, current.original)
          ? current
          : editorFor(current.date, props.days),
      );
  }, [props.days, locked]);

  useLeaveGuard(locked);

  const reviewHeading = useNoticeFocus(reviewing ? "review" : null);
  const unsavedHeading = useNoticeFocus(destination);

  /**
   * Takes the page back to the top of the card where that is above the window. `change` puts another day there first: the
   * card may grow with it, and then the page knows so before it sets off (responsive-and-hover.css).
   */
  function showEditor(change?: () => void): void {
    if (change !== undefined) flushSync(change);
    const card = editorElement.current;
    if (card !== null && card.getBoundingClientRect().top < 0) glideTo(card);
  }

  function showRecord(): void {
    const record = document.getElementById("expense-record");
    if (record !== null) glideTo(record);
  }

  function openDay(date: IsoDate): void {
    if (busy || waiting) return;
    if (date === editor.date) return;
    if (dirty && date !== editor.date) {
      setDestination(date);
      return;
    }
    setEditor(editorFor(date, props.days));
    setWeek(date);
    setReviewing(false);
    setFeedback("");
    setDestination(null);
  }

  /** Opens a day from another part of the page. */
  function showDay(date: IsoDate): void {
    showEditor(() => {
      openDay(date);
    });
  }

  function updateField(index: number, value: string): void {
    if (hidden || busy || waiting) return;
    setEditor((current) => ({
      ...current,
      draft: current.draft.map((text, field) => (field === index ? value : text)) as unknown as ExpenseDraft,
    }));
    setReviewing(false);
    setFeedback("");
  }

  function discard(): void {
    if (waiting || busy) return;
    if (destination !== null) showEditor();
    const next = destination ?? editor.date;
    setEditor(editorFor(next, props.days));
    setWeek(next);
    setDestination(null);
    setReviewing(false);
    setFeedback("Draft discarded. Saved entries have not changed.");
  }

  async function save(confirmed = false): Promise<void> {
    if (pending === null && cannotSave) return;
    if (pending === null && needsCorrection && !confirmed) {
      setReviewing(true);
      return;
    }
    const request = pending ?? { date: editor.date, amounts: parsed.amounts, expectedRevision: editor.revision };
    await run(async () => {
      setFeedback(pending === null ? "Saving your entry…" : "Checking the original save…");
      try {
        const result = await props.onSave(request, pending !== null);
        if (result.status === "saved") {
          setPending(null);
          setReviewing(false);
          setEditor(editorFor(destination ?? request.date, result.days));
          if (destination !== null) {
            setWeek(destination);
            showEditor();
          }
          setDestination(null);
          const words = demo ? saveText.expense.savedInDemo : saveText.expense.text(result);
          setAnswer({ words, saved: destination === null });
        } else if (isUncertainSave(result)) {
          setPending(request);
          setFeedback(result.message);
        } else {
          setPending(null);
          setFeedback(result.message);
          setReviewing(false);
        }
      } catch {
        setPending(request);
        setFeedback(saveText.expense.lost);
      }
    });
  }

  function chooseVersion(conflict: ExpenseConflict, amounts: ExpenseAmounts): void {
    if (hidden || locked) {
      setFeedback(
        hidden
          ? "Show amounts before reviewing a version."
          : "Save or discard your current draft before reviewing another version.",
      );
      return;
    }
    showEditor(() => {
      setEditor({
        date: conflict.date,
        original: amounts,
        revision: conflict.revision,
        draft: expenseDraftFor(amounts),
        resolving: true,
      });
      setWeek(conflict.date);
      setReviewing(false);
      setFeedback(
        "Review these amounts, then save the correction to resolve the conflicting versions. Both earlier versions remain in history.",
      );
    });
  }

  function recoverVersion(command: ExpenseCommand): void {
    if (hidden || locked || !props.ready || selectedConflict !== undefined) return;
    const current = editorFor(editor.date, props.days);
    setEditor({ ...current, draft: expenseDraftFor(command.amounts) });
    setReviewing(false);
    setFeedback(
      "Earlier amounts copied into this draft. Review and confirm the correction to save them as a new version; your current saved entry has not changed.",
    );
  }

  async function checkStoredSave(): Promise<void> {
    const { onCheckPending } = props;
    if (onCheckPending === undefined) return;
    await run(async () => {
      try {
        const result = await onCheckPending();
        setFeedback(saveText.expense.checked(result));
        if (result.status === "saved") setEditor(editorFor(editor.date, result.days));
      } catch {
        setFeedback(saveText.expense.notChecked);
      }
    });
  }

  /** Gives up an unresolved save once Google confirms it never arrived; its amounts return to the form for review. */
  async function discardStoredSave(): Promise<boolean> {
    const { onDiscardPending } = props;
    if (onDiscardPending === undefined) return false;
    const discarded = await run(async () => {
      try {
        const result = await onDiscardPending();
        if (result.status === "kept") {
          setFeedback(result.message);
          return false;
        }
        setPending(null);
        setEditor({ ...editorFor(result.date, result.days), draft: expenseDraftFor(result.amounts) });
        setWeek(result.date);
        setFeedback(saveText.expense.discarded(result));
        return true;
      } catch {
        setFeedback(saveText.expense.notDiscarded);
        return false;
      }
    });
    return discarded ?? false;
  }

  // Previous and Next step one calendar day, weekends included, so any date can be viewed. Only a workday can be recorded.
  const previousDay = shiftDate(editor.date, -1);
  const nextDay = shiftDate(editor.date, 1);
  const previousWorkday = adjacentWorkday(editor.date, -1);
  const nextWorkday = adjacentWorkday(editor.date, 1);
  const stepName = (direction: "Previous" | "Next", target: IsoDate | null): string =>
    `${direction} day${target === null ? "" : `, ${weekdayLabel(target)} ${formatDateLong(target)}`}`;
  const entryDisabled =
    busy ||
    waiting ||
    !isWorkday(editor.date) ||
    editor.date > props.today ||
    !props.ready ||
    (selectedConflict !== undefined && !editor.resolving);
  const yearConflictNote = yearConflicts.length > 0;
  const recordsNotice = demo ? "" : (props.message ?? "");
  // A weekend or a future day cannot be recorded, so an empty one shows only why, not a form that cannot be used.
  const recordable = isWorkday(editor.date) && editor.date <= props.today;
  const showForm = recordable || filled > 0;
  return {
    hidden,
    editor,
    setEditor,
    week,
    setWeek,
    year,
    setYear,
    policy,
    setPolicy,
    busy,
    feedback: viewNote ?? feedback,
    saved: saved && !dirty,
    pending,
    reviewing,
    setReviewing,
    destination,
    setDestination,
    reviewOnly,
    setReviewOnly,
    month,
    setMonth,
    editorElement,
    reviewHeading,
    unsavedHeading,
    showDay,
    showRecord,
    parsed,
    needsCorrection,
    entryStatus,
    filled,
    missingRequired,
    requiredEntered,
    dirty,
    waiting,
    locked,
    demo,
    conflicts,
    report,
    yearConflicts,
    reportReady,
    editorDay,
    selectedConflict,
    earlierVersions,
    selectedKind,
    dates,
    weekDays,
    weekHasConflict,
    weekTotal,
    weekPartial,
    years,
    matchingDays,
    displayedDays,
    total,
    cannotSave,
    openDay,
    updateField,
    discard,
    save,
    chooseVersion,
    recoverVersion,
    checkStoredSave,
    discardStoredSave,
    stepName,
    previousDay,
    nextDay,
    previousWorkday,
    nextWorkday,
    entryDisabled,
    yearConflictNote,
    recordsNotice,
    recordable,
    showForm,
  };
}

/** What each section of the screen receives: the screen props and the editor's state and actions. */
export interface ExpenseShared {
  readonly props: ExpensesViewProps;
  readonly x: ReturnType<typeof useExpenseEditor>;
}
