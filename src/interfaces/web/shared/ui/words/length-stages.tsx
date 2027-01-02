import type { JSX } from "preact";
import "./length-stages.css";

/** The same words in one or more stages, longest first: `["Market · 7 of 8 funds", "Market · 7 of 8"]`. */
export type StagedWords = string | readonly [string, ...string[]];

/** The whole words, whatever length is drawn: for a name, a title or a measure. */
export function fullWords(words: StagedWords): string {
  return typeof words === "string" ? words : words[0];
}

/**
 * Length Stages: the same words in several lengths, showing the longest that fits the room they have, not the window's.
 *
 * Every stage says the same thing, and an amount is never one of them: money is not shortened. A screen reader, find in
 * page and a copy always get the full words. Only the last stage may end in an ellipsis, when even that has no room.
 *
 * The browser chooses the length while it lays the line out (length-stages.css), so nothing is measured in script and the
 * right words stand in every frame of a resize. The box asks for the width of the full words and takes less when it is
 * given less, so the place it stands in must let it shrink (`min-width: 0`). A place that wants the shortest words even
 * where longer ones would fit sets `--length-stage: shortest`, and one that gives up only the full words
 * `--length-stage: shorter`: where a narrower layout would otherwise bring longer words back, so narrower never means
 * longer.
 *
 * Rows of a list and buttons side by side change length together: give each the longest words of the group as `beside`,
 * and all of them run out of room at the same width, as long as each is given the same room. A place too narrow even for
 * the shortest words, such as a small phone with large text, sets `--length-stage: whole`: the full words, on as many
 * lines as they need.
 *
 * @catalogue Words
 * @instead a long and a short form swapped by a breakpoint, or an ellipsis where shorter words would do
 */
export function LengthStages(props: {
  readonly words: StagedWords;
  /** The longest words of the group these stand in, in the same stages. */
  readonly beside?: readonly StagedWords[];
}): JSX.Element {
  const [full, ...shorter] = stagesOf(props.words);
  if (shorter.length === 0) return <span class="length-stages-last">{full}</span>;
  const room = (props.beside ?? []).map(stagesOf);
  return (
    <span class="length-stages">
      <ShorterWords words={shorter} room={room.map((words) => words.slice(1))} />
      <span class="length-stages-words">
        {full}
        <GroupRoom room={room} />
      </span>
    </span>
  );
}

/** Every stage, longest first, also of words that have only one. */
export function stagesOf(words: StagedWords): readonly string[] {
  return typeof words === "string" ? [words] : words;
}

/** The lengths after the first, each holding the room for the ones after it. They are drawn, and are not in the text. */
function ShorterWords(props: {
  readonly words: readonly string[];
  readonly room: readonly (readonly string[])[];
}): JSX.Element {
  const [longest, ...shorter] = props.words;
  if (shorter.length === 0)
    return <span class="length-stages-last length-stages-shorter" aria-hidden="true" data-words={longest} />;
  return (
    <span class="length-stages length-stages-shorter" aria-hidden="true">
      <ShorterWords words={shorter} room={props.room.map((words) => words.slice(1))} />
      <span class="length-stages-words" data-words={longest}>
        <GroupRoom room={props.room} />
      </span>
    </span>
  );
}

/**
 * The width of the group's longest words in this stage, with no height and nothing to see: one element with a line for each.
 * An element for each made these copies half of everything on Reports.
 */
function GroupRoom(props: { readonly room: readonly (readonly string[])[] }): JSX.Element | null {
  const words = new Set(props.room.flatMap(([longest]) => (longest === undefined ? [] : [longest])));
  if (words.size === 0) return null;
  return <span class="length-stages-room" aria-hidden="true" data-words={[...words].join("\n")} />;
}
