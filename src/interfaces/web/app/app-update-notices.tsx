import type { JSX } from "preact";
import { Notice } from "../shared/controls/notice";
import { ShowWhen } from "../shared/ui/show-when";
import { Button } from "../shared/controls/actions/button";

/**
 * A newer version waiting while a review is open. It is the one update notice with a notice of its own, because it has to say why
 * the update cannot load yet. When nothing blocks it the top bar carries a dot on its refresh button instead
 * (toolbar/update-now-button.tsx), and the version that just arrived is a chip there (toolbar/update-chip.tsx).
 */
export function AppUpdateNotices(props: {
  applyUpdate: (() => void) | null;
  importLocked: boolean;
  expenseLocked: boolean;
}): JSX.Element {
  const { applyUpdate, importLocked, expenseLocked } = props;
  const blocked = importLocked || expenseLocked;
  return (
    <ShowWhen value={blocked && applyUpdate !== null}>
      <Notice tone="info" class="app-update" action={<Button disabled>Reload to update</Button>}>
        <p>
          A new version of FolioDash is ready.
          {importLocked && <> Finish the import or return to statement selection before updating.</>}
          {expenseLocked && <> Save or discard the expense draft, or check its uncertain save, before updating.</>}
        </p>
      </Notice>
    </ShowWhen>
  );
}
