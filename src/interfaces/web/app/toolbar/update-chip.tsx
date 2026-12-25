import type { JSX } from "preact";
import { describeBuild } from "../platform/update-notice";
import { Button } from "../../shared/controls/actions/button";

/**
 * Which version just arrived, as a quiet chip beside the refresh button. Its text is the revision; the build time is its
 * tooltip. A press dismisses it for good. It is hidden on a phone, where the bar has no room for it.
 *
 * @catalogue Messages and status
 * @instead a banner for the version that just arrived
 */
export function UpdateChip(props: { readonly build: string; readonly onDismiss: () => void }): JSX.Element {
  const { revision, builtAt } = describeBuild(props.build);
  return (
    <Button
      level="bare"
      class="status-chip update-chip"
      title={builtAt === null ? "Dismiss" : `Built ${builtAt}. Press to dismiss.`}
      onClick={props.onDismiss}
    >
      Updated to <strong>{revision}</strong>
    </Button>
  );
}
