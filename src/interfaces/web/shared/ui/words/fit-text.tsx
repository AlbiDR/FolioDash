import type { JSX } from "preact";
import "./fit-text.css";

/** The same words in one or more lengths, longest first: `["Market · 7 of 8 funds", "Market · 7 of 8"]`. */
export type FitWords = string | readonly [string, ...string[]];

/** The whole words, whatever length is drawn: for a name, a title or a measure. */
export function fullWords(words: FitWords): string {
  return typeof words === "string" ? words : words[0];
}

/**
 * Words that shorten in steps when space is tight: the longest of their lengths that fits the room they have, not the
 * window's.
 *
 * Every length says the same thing, and an amount is never one of them: money is not shortened. A screen reader, find in
 * page and a copy always get the full words. Only the last length may end in an ellipsis, when even that has no room.
 *
 * The browser chooses the length while it lays the line out (fit-text.css), so nothing is measured in script and the
 * right words stand in every frame of a resize. The box asks for the width of the full words and takes less when it is
 * given less, so the place it stands in must let it shrink (`min-width: 0`). A place that wants the shortest words even
 * where longer ones would fit sets `--fit-words: shortest`.
 *
 * @catalogue Words
 * @instead a long and a short form swapped by a breakpoint, or an ellipsis where shorter words would do
 */
export function FitText(props: { readonly words: FitWords }): JSX.Element {
  const [full, ...shorter] = typeof props.words === "string" ? [props.words] : props.words;
  if (shorter.length === 0) return <span class="fit-text-last">{full}</span>;
  return (
    <span class="fit-text">
      <ShorterWords words={shorter} />
      <span class="fit-text-words">{full}</span>
    </span>
  );
}

/** The lengths after the first, each holding the room for the ones after it. They are drawn, and are not in the text. */
function ShorterWords(props: { readonly words: readonly string[] }): JSX.Element {
  const [longest, ...shorter] = props.words;
  if (shorter.length === 0)
    return <span class="fit-text-last fit-text-shorter" aria-hidden="true" data-words={longest} />;
  return (
    <span class="fit-text fit-text-shorter" aria-hidden="true">
      <ShorterWords words={shorter} />
      <span class="fit-text-words" data-words={longest} />
    </span>
  );
}
