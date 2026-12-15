import type { JSX } from "preact";
import { Banner } from "../shared/controls/banner";
import { ShowWhen } from "../shared/ui/show-when";

/** The two update notices: which version just arrived, and a newer one that is waiting for the person's choice. */
export function AppUpdateNotices(props: {
  applyUpdate: (() => void) | null;
  updatedTo: string | null;
  acknowledgeUpdate: () => void;
  importLocked: boolean;
  expenseLocked: boolean;
}): JSX.Element {
  const { applyUpdate, updatedTo, acknowledgeUpdate, importLocked, expenseLocked } = props;
  return (
    <>
      <ShowWhen value={updatedTo}>
        <Banner
          kind="app-update"
          action={
            <button type="button" onClick={acknowledgeUpdate}>
              Dismiss
            </button>
          }
        >
          FolioDash was updated. Now running {updatedTo}.
        </Banner>
      </ShowWhen>
      <ShowWhen value={applyUpdate}>
        {(apply) => (
          <Banner
            kind="app-update"
            action={
              <button type="button" disabled={importLocked || expenseLocked} onClick={apply}>
                Reload to update
              </button>
            }
          >
            A new version of FolioDash is ready.
            {importLocked && <> Finish the import or return to statement selection before updating.</>}
            {expenseLocked && <> Save or discard the expense draft, or check its uncertain save, before updating.</>}
          </Banner>
        )}
      </ShowWhen>
    </>
  );
}
