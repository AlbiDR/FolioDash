import type { JSX } from "preact";
import { commitUrl, describeBuild } from "../platform/update-notice";
import { Button } from "../../shared/controls/actions/button";

/**
 * Which version just arrived, as a quiet chip beside the refresh button. Its revision leads to the commit on GitHub, in a new
 * tab. A press on the words dismisses the chip for good; their tooltip has the build time. It is hidden on a phone, where the
 * bar has no room for it.
 *
 * @catalogue Messages and status
 * @instead a banner for the version that just arrived
 */
export function UpdateChip(props: { readonly build: string; readonly onDismiss: () => void }): JSX.Element {
  const { revision, builtAt } = describeBuild(props.build);
  const commit = commitUrl(revision);
  return (
    <span class="update-chip">
      <Button
        level="bare"
        class="update-words"
        title={builtAt === null ? "Dismiss" : `Built ${builtAt}. Press to dismiss.`}
        onClick={props.onDismiss}
      >
        Updated to
      </Button>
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
