// The keyboard contract is Bklit UI's SegmentedControl (github.com/bklit/bklit-ui, apps/web/components/ui/segmented-control.tsx,
// MIT License, Copyright (c) 2026 uixmat), ported to Preact; docs/design/component-sources.md keeps the notice. The track and
// its thumb are FolioDash's own (shared/motion/flow/).
import type { JSX } from "preact";
import { Button } from "../controls/actions/button";
import { choiceForKey } from "../controls/choices/choice-keys";
import { useTrackSlide } from "../controls/choices/use-track-slide";
import { ChoiceThumb } from "../motion/flow/choice-thumb";
import { LengthStages, type StagedWords, fullWords, stagesOf } from "./words/length-stages";

/**
 * One of several options: options side by side in a sunken track, and a raised thumb over the chosen
 * one that flows to the next. Every option is as wide as the others and none moves when another is chosen.
 *
 * `size` says what the track holds: "tab" for words, "range" for a chart's period and "step" for the words beside a
 * chart's title. Nothing is chosen while `value` is "", for a question that never answers itself: the thumb comes with the
 * first choice. An option whose label has several Length Stages shows the shortest where
 * its place asks for it (`--length-stage`), and is always named by the full one. Written out, a chart's periods are each as
 * wide as their own words.
 *
 * A range can also be slid along, like a scale (use-track-slide.ts). There a `minor` option is a dot on the
 * narrowest phones until it is chosen.
 *
 * @catalogue Fields and choices
 * @instead period tabs or buttons made by hand
 */
export function RangeSelector<Id extends string>(props: {
  readonly label: string;
  readonly options: readonly {
    readonly id: Id;
    readonly label: StagedWords;
    readonly minor?: boolean;
  }[];
  readonly value: Id | "";
  readonly onChange: (id: Id) => void;
  readonly size?: "tab" | "range" | "step";
}): JSX.Element {
  const { aimed, handlers } = useTrackSlide((place) => {
    const option = props.options[place];
    if (option !== undefined && option.id !== props.value) props.onChange(option.id);
  });
  return (
    <div
      class="range-selector choice-track choice-options"
      data-size={props.size ?? "tab"}
      role="group"
      aria-label={props.label}
      data-sliding={aimed === null ? undefined : ""}
      {...(props.size === "range" ? handlers : {})}
      onKeyDown={(event) => {
        const chosen = props.options.findIndex((option) => option.id === props.value);
        const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
        const target = choiceForKey(event, chosen, props.options.length, rtl);
        const option = target === null ? undefined : props.options[target];
        if (target === null || option === undefined) return;
        event.preventDefault();
        props.onChange(option.id);
        event.currentTarget.querySelectorAll<HTMLButtonElement>(":scope > button")[target]?.focus();
      }}
    >
      {props.options.map((option, place) => (
        <Button
          level="bare"
          key={option.id}
          data-minor={option.minor === true ? "" : undefined}
          aria-pressed={option.id === props.value}
          tabIndex={option.id === props.value || (props.value === "" && place === 0) ? 0 : -1}
          onClick={() => {
            props.onChange(option.id);
          }}
        >
          <span
            class="choice-word"
            data-word={fullWords(option.label)}
            data-short={stagesOf(option.label).slice(1).at(-1)}
          >
            {typeof option.label === "string" ? option.label : <LengthStages words={option.label} />}
          </span>
        </Button>
      ))}
      <ChoiceThumb
        chosen={aimed ?? props.options.findIndex((option) => option.id === props.value)}
        words={props.options.map((option) => option.label)}
      />
    </div>
  );
}
