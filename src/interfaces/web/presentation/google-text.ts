import type { SignInFailure } from "../../../applications/session/session-model";

/**
 * Why a Google sign-in failed: one sentence for each reason, the same on every screen. What the failure means there
 * (nothing was saved, nothing was changed) is the screen's to add, through `signInFailed`.
 */
export const SIGN_IN_REASON: Readonly<Record<SignInFailure, string>> = {
  blocked: "The Google window was blocked. Allow pop-ups for this site and try again.",
  timeout: "Google sign-in took too long. Close the old Google window and try again.",
  denied: "Permission was declined.",
  closed: "The sign-in window was closed.",
  unavailable: "Google sign-in could not start.",
};

/**
 * A failed sign-in, followed by what it means here: "Nothing was saved." only where nothing could have been.
 *
 * @catalogue Words
 * @instead a screen's own sentence for a failed Google sign-in
 */
export function signInFailed(reason: SignInFailure, consequence: string): string {
  return `${SIGN_IN_REASON[reason]} ${consequence}`;
}
