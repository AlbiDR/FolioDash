import type { ConnectOutcome, SignInFailure } from "../../../../applications/session/session-model";
import { countOf } from "../../presentation/count-text";
import { signInFailed } from "../../presentation/google-text";

/**
 * What a person reads about connecting to Google. The sample's notice can show it on the first screen, so it stays apart
 * from the wording of Your data (account-text.ts), which loads with that screen.
 */

export interface Message {
  readonly good: boolean;
  /** Nobody can say yet what the action did: it is shown as an unknown outcome, never as a failure or a success. */
  readonly uncertain?: boolean;
  readonly title: string;
  readonly body: string;
}

const CALL_FAILED: Readonly<Record<string, string>> = {
  unauthorised:
    "Google no longer accepts this session. Choose Reconnect with Google. FolioDash asks for the account it remembers; if that is not the account that owns your FolioDash sheet, choose Use a different Google account.",
  forbidden: "Google refused the request. Check that you allowed FolioDash to create and manage its own spreadsheet.",
  "not-found": "Google could not find the spreadsheet. Open Your data to check it.",
  unavailable: "Google is busy or unavailable. Try again shortly.",
  network: "The browser could not reach Google. Check your connection and try again.",
  unexpected: "Google answered in a way this app does not understand. Nothing was changed.",
};

/** What a failed sign-in means in Your data, after the reason every screen gives. */
const SIGN_IN_ENDING: Readonly<Record<SignInFailure, string>> = {
  blocked: "Nothing was created or changed.",
  timeout: "Your saved copy is still available.",
  denied: "Nothing was created or changed.",
  closed: "Nothing was created or changed.",
  unavailable: "Check that this site's address is allowed for its client ID. Nothing was created or changed.",
};
export const notSignedIn = (reason: SignInFailure): Message => ({
  good: false,
  title: "Not signed in",
  body: signInFailed(reason, SIGN_IN_ENDING[reason]),
});

/** What a connect or sync result says to the person, in plain words. */
export function describeConnect(outcome: ConnectOutcome): Message {
  switch (outcome.status) {
    case "superseded":
      return {
        good: false,
        title: "This check was superseded",
        body: "A newer check or connection change replaced this request. Your saved copy was not changed by this request. Check the current connection status.",
      };
    case "connected":
      if (outcome.created)
        return {
          good: true,
          title: "Your Google Sheet is ready",
          body: "A private spreadsheet was created in your Google Drive. Import your first bank statement to start your portfolio.",
        };
      if (outcome.changed)
        return {
          good: true,
          title: "Updated from your Google Sheet",
          body: `Loaded ${countOf(outcome.statements, "statement")}.`,
        };
      return {
        good: true,
        title: "Already up to date",
        body: `Your saved copy matches your Google Sheet (${countOf(outcome.statements, "statement")}).`,
      };
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "call-failed":
      return {
        good: false,
        title: outcome.failure === "unauthorised" ? "Reconnect with Google" : "Could not reach your Google Sheet",
        body: `${CALL_FAILED[outcome.failure] ?? "Something went wrong."} Your saved copy was not changed.`,
      };
    case "needs-attention":
      return { good: false, title: "Your Google Sheet needs attention", body: outcome.message };
  }
}
