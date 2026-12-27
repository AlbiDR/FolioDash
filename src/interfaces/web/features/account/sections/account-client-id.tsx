import type { JSX } from "preact";
import { Field } from "../../../shared/controls/field";
import type { AccountShared } from "../use-account-controller";
import { Disclosure } from "../../../shared/controls/disclosure";
import { Button } from "../../../shared/controls/actions/button";
import { ShowWhen } from "../../../shared/ui/show-when";

export function AccountClientId(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { actions, busy, clientText, setClientText, clientError, setClientError } = x;
  return (
    <ShowWhen value={!props.clientConfigured}>
      {() => (
        <Disclosure summary="Advanced: Google client ID" open>
          <p class="hint">
            A hosted FolioDash already has this. It is the OAuth client ID of the Google Cloud project that signs people
            in. It is public by design and is not a secret.
          </p>
          <Field
            id="client-id"
            label="Google OAuth client ID"
            error={
              clientError ? "That does not look like a client ID. It ends with .apps.googleusercontent.com." : undefined
            }
          >
            {(control) => (
              <input
                {...control}
                type="text"
                autoComplete="off"
                spellcheck={false}
                disabled={busy}
                value={clientText}
                onInput={(event) => {
                  setClientText(event.currentTarget.value);
                  setClientError(false);
                }}
              />
            )}
          </Field>
          <Button
            disabled={busy}
            onClick={() => {
              const accepted = actions.setClientId(clientText);
              setClientError(!accepted);
              if (!accepted) document.getElementById("client-id")?.focus();
            }}
          >
            Save client ID
          </Button>
        </Disclosure>
      )}
    </ShowWhen>
  );
}
