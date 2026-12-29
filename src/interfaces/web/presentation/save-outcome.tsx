import type { ComponentChildren, JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { CheckResult, RecordResult } from "../../../applications/import/import-model";
import { type UncertainSave, isUncertainSave } from "../../../applications/session/uncertain-save";
import { CheckSaveButton } from "../shared/controls/check-save-button";
import { Notice } from "../shared/controls/notice";
import { announce, spokenKey, spokenText } from "../shared/hooks/announce";
import { ShowWhen } from "../shared/ui/show-when";
import { saveText } from "./save-text";

type Answer = RecordResult | CheckResult;

/** The statuses that say what the spreadsheet holds and still have something to explain. No uncertain status is one. */
type SettledStatus<T extends Answer> = Exclude<T["status"], UncertainSave<T>["status"] | "recorded">;

/** A save that did not simply succeed, with what only its screen can say about it. */
export interface SaveToExplain<T extends Answer> {
  /** What the save, or a check of it, answered. It alone decides whether a check or a next step is offered. */
  readonly answer: T;
  readonly title: string;
  /**
   * The paragraphs and lists, from `saveText`. They show whatever can or cannot be pressed. Not to try an uncertain save
   * again is said here for every screen, so no screen can forget it or say the opposite.
   */
  readonly words: ComponentChildren;
  /**
   * What the person can press next, for every settled status, or `null` where that is nothing. An uncertain status has
   * no place here, so sending again cannot be offered for one. Left out when the screen's own controls carry on.
   */
  readonly next?: Readonly<Record<SettledStatus<T>, ComponentChildren>>;
}

/**
 * Speaks a notice again when a check has ended with the very same words: they stayed on the page and are not news to it.
 * One that is on its way out has nothing more to say.
 */
function useSameAnswerSpoken(heading: RefObject<HTMLElement | null>, shown: boolean, checking: boolean): void {
  const asked = useRef<string | null>(null);
  useLayoutEffect(() => {
    const notice = shown ? (heading.current?.closest("[data-spoken]") ?? null) : null;
    const words = notice === null ? null : spokenKey(notice);
    if (!checking && asked.current !== null && asked.current === words && notice !== null)
      announce(spokenText(notice), notice.getAttribute("data-spoken") === "urgent" ? "urgent" : "polite");
    asked.current = checking ? words : null;
  }, [heading, shown, checking]);
}

/**
 * What a screen shows when a save to the person's spreadsheet did not simply succeed. An uncertain answer offers the
 * check and never anything else, in the quiet card of an unknown outcome; a settled one offers the screen's next step
 * and never the check, as an error; `recorded` shows nothing.
 *
 * It only shows. The screen sends, checks, and keeps its own stage and lock.
 *
 * @catalogue Messages and status
 * @instead a screen's own message for a failed or uncertain save
 */
export function SaveOutcome<T extends Answer>(props: {
  /** `null` while there is nothing to explain. */
  readonly outcome: SaveToExplain<T> | null;
  /** `undefined` when there is no spreadsheet to ask. The words then stay, without a button, and say to connect one. */
  readonly check: { readonly onCheck: () => void; readonly checking?: boolean } | undefined;
  /** The title's place in the outline of its screen. */
  readonly level: 3 | 4;
}): JSX.Element {
  const { outcome, check, level } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const explained = outcome?.answer.status === "recorded" ? null : outcome;
  useSameAnswerSpoken(heading, explained !== null, check?.checking === true);
  return (
    <ShowWhen value={explained}>
      {({ answer, title, words, next }: SaveToExplain<T>) => (
        <Notice
          tone={isUncertainSave(answer) ? "unknown" : "error"}
          level={level}
          title={title}
          titleRef={heading}
          action={
            isUncertainSave(answer)
              ? check !== undefined && <CheckSaveButton {...check} />
              : // `recorded` never gets here, so a settled status is one of these.
                next?.[answer.status as SettledStatus<T>]
          }
        >
          {words}
          {/* A save that arrived already says not to repeat it, so it only needs the way to a check it cannot press. */}
          {isUncertainSave(answer) && (answer.status !== "saved-not-reloaded" || check === undefined) && (
            <p class="notice-next">{saveText.doNotRepeat(check !== undefined)}</p>
          )}
        </Notice>
      )}
    </ShowWhen>
  );
}
