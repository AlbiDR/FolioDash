// The keyboard contract is Bklit UI's SegmentedControl (github.com/bklit/bklit-ui, apps/web/components/ui/segmented-control.tsx,
// MIT License, Copyright (c) 2026 uixmat), ported to Preact; docs/design/component-sources.md keeps the notice. The track and
// its thumb are FolioDash's own (shared/motion/flow/).
import type { JSX } from "preact";
import { Button } from "../controls/actions/button";
import { choiceForKey } from "../controls/choices/choice-keys";
import { ChoiceThumb } from "../motion/flow/choice-thumb";
import { LengthStages } from "./words/length-stages";

/**
 * One of several options: options side by side in a sunken track, and a raised thumb over the chosen
 * one that flows to the next. Every option is as wide as the others and none moves when another is chosen.
 *
 * `size` says what the track holds: "tab" for words, "range" for a chart's period and "step" for the words beside a
 * chart's title. Nothing is chosen while `value` is "", for a question that never answers itself: the thumb comes with the
 * first choice. An option with a `short` form shows that where its place asks for the
 * shortest words (`--length-stage`), and is always named by its full label. Written out, a chart's periods are each as
 * wide as their own words.
 *
 * @catalogue Fields and choices
 * @instead period tabs or buttons made by hand
 */
export function RangeSelector<Id extends string>(props: {
  readonly label: string;
  readonly options: readonly { readonly id: Id; readonly label: string; readonly short?: string }[];
  readonly value: Id | "";
  readonly onChange: (id: Id) => void;
  readonly size?: "tab" | "range" | "step";
}): JSX.Element {
  return (
    <div
      class="range-selector choice-track choice-options"
      data-size={props.size ?? "tab"}
      role="group"
      aria-label={props.label}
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
          aria-pressed={option.id === props.value}
          tabIndex={option.id === props.value || (props.value === "" && place === 0) ? 0 : -1}
          onClick={() => {
            props.onChange(option.id);
          }}
        >
          <span class="choice-word" data-word={option.label} data-short={option.short}>
            {option.short === undefined ? option.label : <LengthStages words={[option.label, option.short]} />}
          </span>
        </Button>
      ))}
      <ChoiceThumb
        chosen={props.options.findIndex((option) => option.id === props.value)}
        words={props.options.map(({ label, short }) => (short === undefined ? label : [label, short]))}
      />
    </div>
  );
}
