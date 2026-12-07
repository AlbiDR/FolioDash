import type { JSX } from "preact";
import type { SourceStatus } from "../app-model";

/** The status in words: a dot, the full sentence, and on phones the short word the sentence contains. */
export function SourceLabel(props: { readonly source: SourceStatus }): JSX.Element {
  const { source } = props;
  return (
    <>
      <span class="status-dot" aria-hidden="true" />
      <span key={source.label} class="source-label">
        <span class="source-full">{source.label}</span>
        <span class="source-short" aria-hidden="true">
          {source.short}
        </span>
      </span>
    </>
  );
}
