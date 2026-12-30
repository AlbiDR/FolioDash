import type { JSX } from "preact";
import { Button } from "../../shared/controls/actions/button";
import { Notice } from "../../shared/controls/notice";
import { ShowWhen } from "../../shared/ui/show-when";
import type { NavigationLock } from "../navigation-lock";
import type { Leaving } from "./use-leaving";

/** Why the page did not change. Only values that are not saved yet can be left behind from here. */
export function LeaveNotice(props: { readonly lock: NavigationLock | null; readonly leave: Leaving }): JSX.Element {
  const { lock, leave } = props;
  const { notice, leaveTo } = leave;
  return (
    <ShowWhen value={lock !== null && notice !== ""}>
      <Notice
        tone="warning"
        action={
          lock === "draft" &&
          leaveTo !== null && (
            <Button
              onClick={() => {
                leave.leaveAnyway(leaveTo);
              }}
            >
              Leave without saving
            </Button>
          )
        }
      >
        <p>{notice}</p>
      </Notice>
    </ShowWhen>
  );
}
