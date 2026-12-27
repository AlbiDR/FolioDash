import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { AccountShared } from "./use-account-controller";
import { Disclosure } from "../../shared/controls/disclosure";
import { RowLink } from "../../shared/controls/row-link";
import { PrivacyLink } from "../../shared/controls/privacy-link";
import { ConfirmAction } from "../../shared/controls/confirm-action";
import { Card } from "../../shared/controls/cards/card";

export function AccountDeviceSection(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, actions, busy, focusAfterRender, setMessage, signedOut } = x;
  const [asking, setAsking] = useState(false);
  return (
    <Card
      as="section"
      look="plain"
      class="account-device"
      title="Where your data lives"
      titleId="account-device-heading"
      focusable
    >
      <dl class="facts prose">
        <div>
          <dt>Google Drive</dt>
          <dd>
            Your record lives in your Drive. FolioDash can only access the files it created.
            {!signedOut && state.folder?.status === "inside" && props.demo !== true && (
              <>
                {" "}
                <a href={state.folder.folder.url} target="_blank" rel="noreferrer">
                  Open your FolioDash folder
                </a>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>This device</dt>
          <dd>A local copy helps FolioDash open quickly and can be rebuilt from your Google Sheet.</dd>
        </div>
        <div>
          <dt>On a shared device</dt>
          <dd>Anyone using this unlocked browser can see your data. Use Forget this device when you finish.</dd>
        </div>
      </dl>
      {!signedOut && (
        <ConfirmAction
          look="panel"
          asking={asking}
          onAsk={setAsking}
          label="Forget this device"
          question="Forget this device?"
          confirmLabel="Yes, forget this device"
          keepLabel="Keep it"
          disabled={busy}
          onConfirm={() => {
            actions.forget();
            setMessage({
              good: true,
              title: "This device was forgotten",
              body: "The saved copy on this device was removed. Your Google Sheet is unchanged.",
            });
            focusAfterRender("account-connection-heading");
          }}
        >
          This removes the saved copy, Google access and the remembered account from this device and signs you out. Your
          Google Sheet is not touched, and you can continue with Google again any time.
        </ConfirmAction>
      )}
      <div class="account-rows">
        <RowLink href="#checkpoints">View checkpoints</RowLink>
        {!signedOut && (
          <Disclosure summary="How staying connected works">
            <p class="hint">
              FolioDash stays connected on this device until you choose Forget this device. Google's access lasts an
              hour, so it is renewed quietly on your next tap, using the account it remembers; if Google still has your
              session, nothing needs choosing. Changes are checked when you return, reconnect to the internet and every
              minute while visible. Finish or discard an edited draft before automatic checks resume. <PrivacyLink />
            </p>
          </Disclosure>
        )}
      </div>
    </Card>
  );
}
