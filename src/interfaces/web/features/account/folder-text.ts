import type { FolderPlace } from "../../../../applications/session/folder-model";
import type { FolderOutcome } from "../../../../applications/session/session-model";
import { type Message, describeConnect, notSignedIn } from "./connect-text";

const SAME_SHEET = "It stays the same file, with the same link and history.";

/** What Organize will also do to a sheet that is not in the folder yet. Nothing is said once it is. */
export function describeFolderPlan(place: FolderPlace | undefined): string | null {
  if (place?.status === "none")
    return `Organizing also creates a FolioDash folder in your Google Drive and moves your sheet into it. ${SAME_SHEET}`;
  if (place?.status === "outside") return `Organizing also moves your sheet into your FolioDash folder. ${SAME_SHEET}`;
  return null;
}

/** Two folders look alike, so each is named by when it was made, in the person's own time. */
export function describeFolderChoice(createdTime: string): string {
  const made = new Date(createdTime);
  if (Number.isNaN(made.getTime())) return "Use this folder";
  const day = made.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const time = made.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `Use the one from ${day}, ${time}`;
}

/** What came of the move. A sheet that was already there, and a choice that shows itself, need no message. */
export function describeFolder(outcome: FolderOutcome): Message | null {
  switch (outcome.status) {
    case "placed":
      return outcome.moved
        ? {
            good: true,
            title: "Your sheet is in your folder",
            body: "Your sheet is now in your FolioDash folder in Google Drive.",
          }
        : null;
    case "several":
    case "superseded":
      return null;
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "unknown":
      return {
        good: false,
        uncertain: true,
        title: "The move to your folder is not confirmed",
        body: "Google did not confirm that your sheet was moved into its folder. Your records are not affected. Organize again to check and continue.",
      };
    case "failed":
      return {
        good: false,
        title: "Your sheet was not moved into its folder",
        body: `${describeConnect({ status: "call-failed", failure: outcome.failure }).body} Your portfolio works as usual.`,
      };
  }
}
