import type { ComponentChildren, JSX, RefObject } from "preact";
import { LengthStages, type StagedWords, fullWords } from "../../ui/words/length-stages";
import { LiveStatus } from "../live-status";

export interface CardHeaderProps {
  /** With shorter stages, the longest that fits beside the state. */
  readonly title: StagedWords;
  /** The longest words this title ever has, in the same stages, so another title never has another length. */
  readonly titleBeside?: readonly StagedWords[] | undefined;
  readonly titleId?: string | undefined;
  readonly level?: 2 | 3 | undefined;
  /** Code moves focus to the title: the section bar, or a step that ended. */
  readonly focusable?: boolean | undefined;
  /** For code that focuses the title itself; it makes the title focusable. */
  readonly titleRef?: RefObject<HTMLHeadingElement | null> | undefined;
  /** For a title with a size or a cue of its own. */
  readonly titleClass?: string | undefined;
  /** The small label above the title. */
  readonly eyebrow?: string | undefined;
  /** The words under the title. */
  readonly subtitle?: ComponentChildren;
  /** The part a screen reader hears when it changes. */
  readonly spoken?: "title" | "subtitle" | undefined;
  /** Spoken only once it changes, not when the card arrives; `false` speaks it on arrival too. */
  readonly quietAtFirst?: boolean | undefined;
  /** A state beside the title; the words stand below both. `null` keeps the title's row with nothing beside it. */
  readonly state?: ComponentChildren;
  /** Buttons beside the title and its words. */
  readonly controls?: ComponentChildren;
}

/**
 * The title of a card, with the words, state or controls that belong to it. `Card` draws it from its own `title`; on
 * its own it heads a part of a screen that has no card.
 *
 * It adds no wrapper: a card's stylesheet, the chart sizing and the audits read the card's direct children.
 *
 * @catalogue Layout and navigation
 * @instead a heading with the class `card-title`
 */
export function CardHeader({
  title,
  titleBeside,
  titleId,
  level = 2,
  focusable = false,
  titleRef,
  titleClass,
  eyebrow,
  subtitle,
  spoken,
  quietAtFirst = true,
  state,
  controls,
}: CardHeaderProps): JSX.Element {
  const Heading = level === 3 ? "h3" : "h2";
  const heading = {
    id: titleId,
    class: titleClass === undefined ? "card-title" : `card-title ${titleClass}`,
    tabIndex: focusable || titleRef !== undefined ? -1 : undefined,
  };
  const drawn =
    typeof title === "string" ? (
      title
    ) : (
      <LengthStages words={title} {...(titleBeside !== undefined && { beside: titleBeside })} />
    );
  const name =
    spoken === "title" ? (
      // Keyed by its words, so a new title is a new element and its arrival cue plays.
      <LiveStatus
        {...heading}
        as={Heading}
        key={fullWords(title)}
        quietAtFirst={quietAtFirst}
        {...(titleRef !== undefined && { elementRef: titleRef })}
      >
        {drawn}
      </LiveStatus>
    ) : (
      <Heading {...heading} ref={titleRef ?? null}>
        {drawn}
      </Heading>
    );
  const words =
    subtitle === undefined ? null : spoken === "subtitle" ? (
      <LiveStatus class="card-subtitle" quietAtFirst={quietAtFirst}>
        {subtitle}
      </LiveStatus>
    ) : (
      <p class="card-subtitle">{subtitle}</p>
    );
  const label = eyebrow === undefined ? null : <p class="eyebrow">{eyebrow}</p>;
  if (state === undefined && controls === undefined)
    return (
      <>
        {label}
        {name}
        {words}
      </>
    );
  const beside = controls === undefined ? null : words;
  return (
    <>
      <div class="card-head">
        {label === null && beside === null ? (
          name
        ) : (
          <div>
            {label}
            {name}
            {beside}
          </div>
        )}
        {state}
        {controls}
      </div>
      {beside === null && words}
    </>
  );
}
