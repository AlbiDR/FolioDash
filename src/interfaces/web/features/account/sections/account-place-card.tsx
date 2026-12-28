import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { Card } from "../../../shared/controls/cards/card";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { ShowWhen } from "../../../shared/ui/show-when";
import { describeArchive } from "../drive/archive-text";
import type { AccountShared } from "../use-account-controller";

/** The one address worth opening: the folder once the sheet is in it, and the sheet itself until then. */
function DriveLink(p: { readonly shared: AccountShared }): JSX.Element | null {
  const { props, x } = p.shared;
  const { folder, workbook } = x.state;
  if (workbook === null) return null;
  if (props.demo === true) return <p class="place-link">Made up, nothing to open</p>;
  const inside = folder?.status === "inside";
  return (
    <a class="place-link" href={inside ? folder.folder.url : workbook.url} target="_blank" rel="noreferrer">
      {inside ? "Open your FolioDash folder" : "Open in Google Sheets"}
    </a>
  );
}

/** "Where is it?": the original in Drive and the copy on this device. */
export function AccountPlaceCard(p: { readonly shared: AccountShared }): JSX.Element {
  const { state, actions, busy, showAnswer, setMessage, signedOut } = p.shared.x;
  const [asking, setAsking] = useState(false);
  return (
    <Card as="section" class="account-device" title="Where is it?" titleId="account-device-heading">
      <div class="place">
        <h3>In your Google Drive</h3>
        <p>
          {signedOut
            ? "Your records will live in your own Drive, in a folder only you control. FolioDash can open nothing else there."
            : "The original. FolioDash sees only its own files."}
        </p>
        <ShowWhen class="place-archive" value={signedOut ? null : describeArchive(state.archive)}>
          {(sentence) => <p>{sentence}</p>}
        </ShowWhen>
        {!signedOut && <DriveLink shared={p.shared} />}
      </div>
      <div class="place">
        <h3>On this device</h3>
        <p>
          {signedOut
            ? "Nothing yet. A copy is kept here once you connect, so the app opens quickly."
            : "A copy, so the app opens quickly. Anyone who can use this browser can see it."}
        </p>
        {!signedOut && (
          <ConfirmAction
            look="panel"
            class="place-forget"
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
              showAnswer();
            }}
          >
            This removes the saved copy, any unfinished import or typed statement, Google access and the remembered
            account from this device and signs you out. Your Google Sheet is not touched, and you can continue with
            Google again any time.
          </ConfirmAction>
        )}
      </div>
    </Card>
  );
}
