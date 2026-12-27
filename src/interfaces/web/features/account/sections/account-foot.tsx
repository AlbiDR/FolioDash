import type { JSX } from "preact";
import { useId, useRef, useState } from "preact/hooks";
import { Button } from "../../../shared/controls/actions/button";
import { DetailDialog } from "../../../shared/controls/dialog/detail-dialog";
import { PrivacyLink } from "../../../shared/controls/privacy-link";
import type { AccountShared } from "../use-account-controller";

/** The small print: how the connection is kept, and which build this is. */
export function AccountFoot(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const id = useId();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <div class="account-foot">
      {!x.signedOut && (
        <>
          <Button
            ref={opener}
            level="quiet"
            aria-haspopup="dialog"
            aria-controls={id}
            onClick={() => {
              setOpen(true);
            }}
          >
            How staying connected works
          </Button>
          <DetailDialog
            id={id}
            open={open}
            onClose={() => {
              setOpen(false);
            }}
            title="How staying connected works"
            opener={() => opener.current}
          >
            <p>
              FolioDash stays connected on this device until you choose Forget this device. Google's access lasts an
              hour, so it is renewed quietly on your next tap, using the account it remembers; if Google still has your
              session, nothing needs choosing.
            </p>
            <p>
              Changes are checked when you return, reconnect to the internet and every minute while visible. Finish or
              discard an edited draft before automatic checks resume. <PrivacyLink />
            </p>
          </DetailDialog>
        </>
      )}
      {props.build}
    </div>
  );
}
