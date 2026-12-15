import type { JSX } from "preact";
import { Presence } from "../../shared/ui/presence";
import type { AccountShared } from "./use-account-controller";
import { Disclosure } from "../../shared/controls/disclosure";
import { RowLink } from "../../shared/controls/row-link";
import { PrivacyLink } from "../../shared/controls/privacy-link";
import { Notice } from "../../shared/controls/notice";

export function AccountDeviceSection(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const {
    actions,
    busy,
    forgetButton,
    keepButton,
    connectionHeading,
    setMessage,
    confirmForget,
    setConfirmForget,
    signedOut,
  } = x;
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
        <>
          <Presence show={confirmForget}>
            {confirmForget && (
              <Notice
                tone="error"
                title="Forget this device?"
                action={
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        actions.forget();
                        setConfirmForget(false);
                        setMessage({
                          good: true,
                          title: "This device was forgotten",
                          body: "The saved copy on this device was removed. Your Google Sheet is unchanged.",
                        });
                        requestAnimationFrame(() => connectionHeading.current?.focus());
                      }}
                    >
                      Yes, forget this device
                    </button>{" "}
                    <button
                      type="button"
                      ref={keepButton}
                      disabled={busy}
                      onClick={() => {
                        setConfirmForget(false);
                        requestAnimationFrame(() => forgetButton.current?.focus());
                      }}
                    >
                      Keep it
                    </button>
                  </>
                }
              >
                <p>
                  This removes the saved copy, Google access and the remembered account from this device and signs you
                  out. Your Google Sheet is not touched, and you can continue with Google again any time.
                </p>
              </Notice>
            )}
          </Presence>
          {!confirmForget && (
            <button
              type="button"
              ref={forgetButton}
              disabled={busy}
              onClick={() => {
                setConfirmForget(true);
                requestAnimationFrame(() => keepButton.current?.focus());
              }}
            >
              Forget this device
            </button>
          )}
        </>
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
