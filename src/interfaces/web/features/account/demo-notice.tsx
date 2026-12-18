import type { ConnectOutcome } from "../../../../applications/session/session-model";
import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { describeConnect } from "./account-text";
import { Banner } from "../../shared/controls/banner";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { PendingButton } from "../../shared/controls/pending-button";
import { LiveStatus } from "../../shared/controls/live-status";

/**
 * The one form of the sample notice, the same on every screen while nobody is connected: "Sample <thing>." and the
 * one thing to do next. Where Google is set up, that is Continue with Google, with its button. Where it is not, the
 * notice is one line that sends the person to Your data, with no button that could not be pressed. The sign-in prompt
 * replaces the second sentence while it is open. Where the screen is itself the place to connect (Your data), the
 * notice leaves the button to that screen. The privacy policy is linked once by the app shell (PrivacyLink), not here.
 * A failed connection says why here and changes nothing else.
 */
export function DemoNotice(props: {
  /** What the screen shows, completing "Sample …". */
  readonly thing: string;
  /** What connecting lets the person do here, completing "Continue with Google to …". */
  readonly next: string;
  readonly clientConfigured: boolean;
  /** Absent where the screen offers the connection itself. */
  readonly connect?: () => Promise<ConnectOutcome>;
  readonly onConnected?: () => void;
  /** Added after a failed connection, for a screen that keeps work in progress. */
  readonly keptNote?: string;
  /** Already on screen on the previous page: carries on without arriving again. */
  readonly continued?: boolean;
}): JSX.Element {
  const { busy, run } = usePendingAction();
  const [problem, setProblem] = useState<string | null>(null);
  const { connect } = props;
  const kept = props.keptNote === undefined ? "" : ` ${props.keptNote}`;

  async function go(start: () => Promise<ConnectOutcome>): Promise<void> {
    await run(async () => {
      setProblem(null);
      try {
        const outcome = await start();
        if (outcome.status === "connected") props.onConnected?.();
        else {
          const { title, body } = describeConnect(outcome);
          setProblem(`${title}. ${body}${kept}`);
        }
      } catch {
        setProblem(`Google connection did not complete. Nothing was changed.${kept} Try again.`);
      }
    });
  }

  return (
    <Banner
      kind="demo-notice"
      busy={busy}
      continued={props.continued}
      problem={
        problem !== null && (
          <LiveStatus class="field-error" urgent>
            {problem}
          </LiveStatus>
        )
      }
      action={
        connect !== undefined &&
        props.clientConfigured && (
          <PendingButton
            busy={busy}
            label="Continue with Google"
            busyLabel="Waiting for Google…"
            onClick={() => void go(connect)}
          />
        )
      }
    >
      Sample {props.thing}.{" "}
      {busy ? (
        "Complete the Google sign-in to continue."
      ) : !props.clientConfigured && connect !== undefined ? (
        <>
          Start your own on <a href="#connection">Your data</a>.
        </>
      ) : (
        `Continue with Google${connect === undefined ? " below" : ""} to ${props.next}.`
      )}
    </Banner>
  );
}
