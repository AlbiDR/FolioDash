import type { JSX } from "preact";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";

/** The status in words: a dot, and the full sentence or the short words it contains, as the bar has room. */
export function SourceLabel(props: { readonly source: StagedWords }): JSX.Element {
  return (
    <>
      <span class="status-dot" aria-hidden="true" />
      <LengthStages words={props.source} />
    </>
  );
}
