import type { JSX } from "preact";
import { Banner } from "../shared/controls/banner";
import { ShowWhen } from "../shared/ui/show-when";
import { Icon } from "../shared/ui/icons";
import { describeBuild } from "./platform/update-notice";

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
        {(build) => {
          const { revision, builtAt } = describeBuild(build);
          return (
            <Banner
              kind="app-update"
              action={
                <button type="button" class="banner-dismiss" aria-label="Dismiss" onClick={acknowledgeUpdate}>
                  <Icon name="close" size={16} />
                </button>
              }
            >
              FolioDash updated to <strong class="build-revision">{revision}</strong>
              {builtAt !== null && <span class="build-time">, built {builtAt}</span>}
            </Banner>
          );
        }}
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
