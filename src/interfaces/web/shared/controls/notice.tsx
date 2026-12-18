import type { ComponentChildren, JSX, RefObject } from "preact";
import { useId } from "preact/hooks";

/** The look of each tone, from the one notice family in app/styles/content-and-notices.css. */
const TONE_CLASS = {
  info: "notice",
  busy: "notice",
  success: "notice notice-success",
  warning: "notice notice-warning",
  error: "review-problem",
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
   * can call it a success.
   */
  readonly tone: keyof typeof TONE_CLASS;
  /**
   * How it is announced. By default an error interrupts (`alert`) and the rest waits its turn (`status`). `static` is
   * for text that is simply part of the page, or that already sits inside a live region. `region` is a static notice
   * that is a landmark named by its title.
   */
  readonly role?: "status" | "alert" | "static" | "region";
  readonly title?: ComponentChildren;
  /** The title's place in the outline of its screen. */
  readonly level?: 3 | 4;
  /** For a screen that moves focus to the title when the notice appears. */
  readonly titleRef?: RefObject<HTMLHeadingElement | null>;
  /** The words: paragraphs and lists. */
  readonly children?: ComponentChildren;
  /** What the person can do: one or more buttons, always after the words. */
  readonly action?: ComponentChildren;
  /** Needed only where a field's `describedBy` points here. */
  readonly id?: string;
  readonly class?: string;
}): JSX.Element {
  const titleId = useId();
  const { tone, title, role = tone === "error" ? "alert" : "status" } = props;
  const Root = role === "region" ? "section" : "div";
  const Title = props.level === 4 ? "h4" : "h3";
  return (
    <Root
      id={props.id}
      class={`${TONE_CLASS[tone]}${props.class === undefined ? "" : ` ${props.class}`}`}
      role={role === "status" || role === "alert" ? role : undefined}
      aria-labelledby={role === "region" ? titleId : undefined}
      data-busy={tone === "busy" ? true : undefined}
    >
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
      {props.action}
    </Root>
  );
}
