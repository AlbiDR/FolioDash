import type { JSX } from "preact";
import { commitUrl, describeBuild } from "../platform/update-notice";

/**
 * Which version just arrived, as a quiet chip beside the refresh button. Its revision leads to the commit on GitHub, in a new
 * tab, and is the one part that answers a press; the words' tooltip has the build time. It is gone once another page is opened
 * (app.tsx), and hidden on a phone, where the bar has no room for it.
 *
 * @catalogue Messages and status
 * @instead a banner for the version that just arrived
 */
export function UpdateChip(props: { readonly build: string }): JSX.Element {
  const { revision, builtAt } = describeBuild(props.build);
  const commit = commitUrl(revision);
  return (
    <span class="update-chip">
      <span title={builtAt === null ? undefined : `Built ${builtAt}`}>Updated to </span>
      {commit === null ? (
        <strong>{revision}</strong>
      ) : (
        <a href={commit} target="_blank" rel="noopener noreferrer" title="See this version on GitHub">
          {revision}
        </a>
      )}
    </span>
  );
}
