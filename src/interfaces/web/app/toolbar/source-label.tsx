import type { JSX } from "preact";
import { LengthStages } from "../../shared/ui/words/length-stages";
import type { SourceStatus } from "../app-model";

/** The status in words: a dot, and the full sentence or the short words it contains, as the bar has room. */
export function SourceLabel(props: { readonly source: SourceStatus }): JSX.Element {
  const { source } = props;
  return (
    <>
      <span class="status-dot" aria-hidden="true" />
      <LengthStages words={[source.label, source.short]} />
    </>
  );
}
