import type { ConnectOutcome } from "../../../../applications/session/session-model";
import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { describeConnect } from "./account-text";
import { Banner } from "../../shared/controls/banner";

/**
 * The one form of the sample notice, the same on every screen while nobody is connected: "This is a sample <thing>."
 * and the one thing to do next: continue with Google, or set Google up first where it is not set up yet. The sign-in
 * prompt replaces that second sentence while it is open. Where the screen is itself the place to connect (Your data),
 * the notice leaves the button, and the privacy policy link beside it, to that screen. A failed connection says why
 * here and changes nothing else.
 */
export function DemoNotice(props: {
  /** What the screen shows, completing "This is a sample …". */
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
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { connect } = props;
  const kept = props.keptNote === undefined ? "" : ` ${props.keptNote}`;

  async function go(start: () => Promise<ConnectOutcome>): Promise<void> {
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  }

  return (
    <Banner
      kind="demo-notice"
      busy={busy}
      continued={props.continued}
      problem={
        problem !== null && (
          <p class="field-error" role="alert">
            {problem}
          </p>
        )
      }
      action={
        connect !== undefined && (
          <button
            type="button"
            data-working={busy}
            disabled={busy || !props.clientConfigured}
            onClick={() => void go(connect)}
          >
            {busy ? "Waiting for Google…" : "Continue with Google"}
          </button>
        )
      }
      after={
        connect !== undefined && (
          <a class="demo-notice-privacy" href="./privacy/" target="_blank" rel="noopener">
            Privacy policy
          </a>
        )
      }
    >
      This is a sample {props.thing}.{" "}
      {busy ? (
        "Complete the Google sign-in to continue."
      ) : !props.clientConfigured && connect !== undefined ? (
        <>
          Set up Google on <a href="#connection">Your data</a> to {props.next}.
        </>
      ) : (
        `Continue with Google${connect === undefined ? " below" : ""} to ${props.next}.`
      )}
    </Banner>
  );
}
