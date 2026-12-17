import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { AccountShared } from "./use-account-controller";
import { Disclosure } from "../../shared/controls/disclosure";
import { RowLink } from "../../shared/controls/row-link";
import { PrivacyLink } from "../../shared/controls/privacy-link";
import { ConfirmAction } from "../../shared/controls/confirm-action";

export function AccountDeviceSection(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { actions, busy, connectionHeading, setMessage, signedOut } = x;
  const [asking, setAsking] = useState(false);
  return (
    <section class="account-section" aria-labelledby="account-device-heading">
      <h2 id="account-device-heading" class="card-title" tabIndex={-1}>
        Where your data lives
      </h2>
      <RowLink href="#checkpoints">View checkpoints</RowLink>
      <ul class="plain-list">
        <li>
          <strong>Google Sheet:</strong> Your record lives in your Drive. FolioDash can only access the spreadsheet it
          created.
        </li>
        <li>
          <strong>This device:</strong> A local copy helps FolioDash open quickly and can be rebuilt from your Google
          Sheet.
        </li>
        <li>
          <strong>On a shared device:</strong> Anyone using this unlocked browser can see your data. Use Forget this
          device when you finish.
        </li>
      </ul>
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
            requestAnimationFrame(() => connectionHeading.current?.focus());
          }}
        >
          This removes the saved copy, Google access and the remembered account from this device and signs you out. Your
          Google Sheet is not touched, and you can continue with Google again any time.
        </ConfirmAction>
      )}
      {!signedOut && (
        <Disclosure summary="How staying connected works">
          <p class="hint">
            FolioDash stays connected on this device until you choose Forget this device. Google's access lasts an hour,
            so it is renewed quietly on your next tap, using the account it remembers; if Google still has your session,
            nothing needs choosing. Changes are checked when you return, reconnect to the internet and every minute
            while visible. Finish or discard an edited draft before automatic checks resume. <PrivacyLink />
          </p>
        </Disclosure>
      )}
    </section>
  );
}
