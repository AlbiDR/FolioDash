import type { ConnectOutcome } from "../../../../applications/session/session-model";
import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { describeConnect } from "./connect-text";
import { Banner } from "../../shared/controls/banner";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { PendingButton } from "../../shared/controls/pending-button";
import { LiveStatus } from "../../shared/controls/live-status";
import { useChangeCue } from "../../shared/ui/change-cue";
import { ShowWhen } from "../../shared/ui/show-when";
import { LengthStages } from "../../shared/ui/words/length-stages";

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
  // The last answer stays until the next one, so the page is not pulled up and pushed down again by a second try.
  const [problem, setProblem] = useState<{ readonly words: string; readonly attempt: number } | null>(null);
  const fail = (words: string): void => {
    setProblem((last) => ({ words, attempt: (last?.attempt ?? 0) + 1 }));
  };
  const line = useRef<HTMLElement>(null);
  useChangeCue(line, problem?.attempt);
  const { connect } = props;
  const kept = props.keptNote === undefined ? "" : ` ${props.keptNote}`;

  async function go(start: () => Promise<ConnectOutcome>): Promise<void> {
    await run(async () => {
      try {
        const outcome = await start();
        if (outcome.status === "connected") {
          setProblem(null);
          props.onConnected?.();
        } else {
          const { title, body } = describeConnect(outcome);
          fail(`${title}. ${body}${kept}`);
        }
      } catch {
        fail(`Google connection did not complete. Nothing was changed.${kept} Try again.`);
      }
    });
  }

  return (
    <Banner
      kind="demo-notice"
      busy={busy}
      continued={props.continued}
      problem={
        <ShowWhen class="banner-problem" value={problem}>
          {(problem) => (
            <LiveStatus key={problem.attempt} elementRef={line} class="field-error" urgent>
              {problem.words}
            </LiveStatus>
          )}
        </ShowWhen>
      }
      problemWords={problem?.words ?? ""}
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
      {!busy && !props.clientConfigured && connect !== undefined ? (
        // One line: the words before the link shorten, and the link keeps its room.
        <span class="demo-start">
          <LengthStages words={[`Sample ${props.thing}. Start your own on `, "Sample. Start yours on "]} />
          <span class="demo-start-link">
            <a href="#connection">Your data</a>.
          </span>
        </span>
      ) : (
        `Sample ${props.thing}. ${
          busy
            ? "Complete the Google sign-in to continue."
            : `Continue with Google${connect === undefined ? " below" : ""} to ${props.next}.`
        }`
      )}
    </Banner>
  );
}
