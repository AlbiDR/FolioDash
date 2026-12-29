import type { ComponentChildren, JSX, RefObject } from "preact";
import { useId, useRef } from "preact/hooks";
import { useSpoken } from "./live-status";

/** The look of each tone, from the one notice family in app/styles/content-and-notices.css. */
const TONE_CLASS = {
  info: "notice",
  busy: "notice",
  success: "notice notice-success",
  warning: "notice notice-warning",
  error: "review-problem",
  unknown: "notice notice-unknown",
  result: "review-adjustments",
} as const;

/**
 * What the app tells the person, in one anatomy: a title, the words, then what they can do about it. The tone gives the
 * colour and the icon, and an icon's shape differs too, so meaning never rests on colour alone.
 *
 * It arrives and leaves through the `Presence` around it, and through its own entrance where there is none, so it has no
 * motion of its own here. It never hides itself: the screen decides when it goes.
 *
 * @catalogue Messages and status
 * @instead a message box styled by hand
 */
export function Notice(props: {
  /**
   * `info` is something to know, `busy` is work in progress, `result` is what a check or a file produced, before anyone
   * can call it a success. `unknown` is an outcome nobody can answer for yet, such as a save whose answer never came: a
   * quiet card with a question mark, which looks neither failed nor saved.
   */
  readonly tone: keyof typeof TONE_CLASS;
  /**
   * How it is announced. By default an error and an unknown outcome interrupt (`alert`) and the rest waits its turn (`status`). `static` is
   * for text that is simply part of the page, or that already sits inside a live status. `region` is a static notice
   * that is a landmark named by its title. Announced words go through the shared regions (see `LiveStatus`), so a
   * notice that arrives with its words is still heard; its buttons are not read.
   */
  readonly role?: "status" | "alert" | "static" | "region";
  /** For a notice already there when the screen opens: it is spoken only once its words change. */
  readonly quietAtFirst?: boolean;
  readonly title?: ComponentChildren;
  /** The name of a region whose title is a question or a date, so the landmark still says what it is. */
  readonly label?: string;
  /** The title's place in the outline of its screen. */
  readonly level?: 3 | 4;
  /** For a screen that moves focus to the title when the notice appears. */
  readonly titleRef?: RefObject<HTMLHeadingElement | null>;
  /** The words: paragraphs and lists. */
  readonly children?: ComponentChildren;
  /** What the person can do: one or more buttons, always after the words. */
  readonly action?: ComponentChildren;
  /** The answers stand beside the words where there is room, and share one row under them where there is not. */
  readonly beside?: boolean;
  /** Needed only where a field's `describedBy` points here. */
  readonly id?: string;
  readonly class?: string;
}): JSX.Element {
  const titleId = useId();
  const { tone, title, role = tone === "error" || tone === "unknown" ? "alert" : "status" } = props;
  const Root = role === "region" ? "section" : "div";
  const Title = props.level === 4 ? "h4" : "h3";
  const root = useRef<HTMLElement>(null);
  useSpoken(root, role === "alert" ? "urgent" : role === "status" ? "polite" : null, props.quietAtFirst === true);
  const words = (
    <>
      {title !== undefined && (
        <Title
          id={role === "region" ? titleId : undefined}
          ref={props.titleRef ?? null}
          tabIndex={props.titleRef === undefined ? undefined : -1}
        >
          {title}
        </Title>
      )}
      {props.children}
    </>
  );
  return (
    <Root
      ref={root as never}
      id={props.id}
      class={`${TONE_CLASS[tone]}${props.class === undefined ? "" : ` ${props.class}`}`}
      aria-label={role === "region" ? props.label : undefined}
      aria-labelledby={role === "region" && props.label === undefined ? titleId : undefined}
      data-busy={tone === "busy" ? true : undefined}
      data-spoken={role === "alert" ? "urgent" : role === "status" ? "polite" : undefined}
    >
      {props.beside === true ? (
        <div class="notice-beside">
          <div>{words}</div>
          <div class="notice-answers">{props.action}</div>
        </div>
      ) : (
        <>
          {words}
          {props.action}
        </>
      )}
    </Root>
  );
}
