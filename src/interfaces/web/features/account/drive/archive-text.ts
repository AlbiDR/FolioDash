import type { ArchivePlace } from "../../../../../applications/session/archive-model";
import type { ArchiveOutcome } from "../../../../../applications/session/session-model";
import { countOf } from "../../../presentation/count-text";
import { type Message, describeConnect } from "../connect-text";

/** What Organize will add when there is no archive yet. Nothing is said once there is one, or nothing to keep in it. */
export function describeArchivePlan(archive: ArchivePlace | undefined): string | null {
  if (archive?.status !== "none" || archive.statements === 0) return null;
  return `A second file, FolioDash statements, is added with a readable copy of ${archive.statements === 1 ? "your bank statement" : `each of your ${String(archive.statements)} bank statements`}.`;
}

/** Whether the copies are complete, for the card that says where everything is. */
export function describeArchive(archive: ArchivePlace | undefined): string | null {
  if (archive?.status !== "ready" || archive.statements === 0) return null;
  const { statements, waiting } = archive;
  return waiting === 0
    ? `Your statement archive is complete: ${countOf(statements, "statement")}.`
    : `${String(waiting)} of ${countOf(statements, "statement")} still to archive. FolioDash adds ${waiting === 1 ? "it" : "them"} by itself.`;
}

/** What came of the archive while organizing. The portfolio never depends on it, and a failure says so. */
export function describeArchiveOutcome(outcome: ArchiveOutcome): Message | null {
  switch (outcome.status) {
    case "kept":
      return outcome.added === 0
        ? null
        : {
            good: true,
            title: "Your statement archive is complete",
            body: `${countOf(outcome.added, "bank statement was", "bank statements were")} added to your statement archive.`,
          };
    case "nothing":
    case "superseded":
      return null;
    case "unknown":
      return {
        good: false,
        uncertain: true,
        title: "The statement archive is not confirmed",
        body: "Google did not confirm that every statement was archived. Your records are not affected. Organize again to check and continue.",
      };
    case "failed":
      return {
        good: false,
        title: "The statement archive is not complete",
        body: `${describeConnect({ status: "call-failed", failure: outcome.failure }).body} Your portfolio works as usual.`,
      };
  }
}
