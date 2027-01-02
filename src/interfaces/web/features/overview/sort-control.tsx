import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { Icon } from "../../shared/ui/icons";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { useSortMotion } from "./use-holdings-motion";

/** One order of a list. The first one of a control is the order the list has by itself. */
export interface SortChoice {
  readonly id: string;
  /** Its name in the system's own picker. */
  readonly label: string;
  /** The word on the button. A card short of room shows the last stage (`--length-stage`). */
  readonly words: StagedWords;
  readonly disabled?: boolean;
}

/**
 * The one sort of a list: a raised button that names the order, under the system's own picker. The page gives its orders.
 *
 * @catalogue Actions
 * @instead a select box, or buttons, for the order of a list of cards
 */
export function SortControl(props: {
  readonly id: string;
  readonly label: string;
  readonly choices: readonly [SortChoice, ...SortChoice[]];
  readonly value: string;
  readonly onSort: (id: string) => void;
}): JSX.Element {
  const { id, choices, value } = props;
  const place = Math.max(
    0,
    choices.findIndex((choice) => choice.id === value),
  );
  const face = useRef<HTMLSpanElement>(null);
  useSortMotion(face, place);
  return (
    <div class="holdings-sort">
      <label class="visually-hidden" for={id}>
        {props.label}
      </label>
      <span class="holdings-sort-face" aria-hidden="true" ref={face}>
        Sort{" "}
        <span class="holdings-sort-field">
          <LengthStages words={(choices[place] ?? choices[0]).words} />
        </span>
        <Icon name="chevron" size={16} />
      </span>
      {/* shared-allow field-control: the one sort dressed as a button (Sort Default), not a field box */}
      <select
        id={id}
        value={value}
        onChange={(event) => {
          props.onSort(event.currentTarget.value);
        }}
      >
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id} disabled={choice.disabled === true}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  );
}
