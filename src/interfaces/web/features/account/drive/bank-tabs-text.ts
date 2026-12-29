import type { BankTabsOutcome } from "../../../../../applications/session/session-model";
import { countOf } from "../../../presentation/count-text";
import { type Message, describeConnect } from "../connect-text";

/** Why the old bank tabs can go, above the question that lets them. The archive may still have to be made in the same press. */
export function describeOldTabs(count: number, archived: boolean): string {
  const one = count === 1;
  const holds = `${archived ? "Your statement archive holds" : "Once your statement archive holds"} the same ${one ? "page" : "pages"}`;
  return `Your sheet still has ${one ? "a tab for one bank statement" : `${String(count)} tabs of bank statements`}. ${holds}, ${archived ? "so " : ""}${one ? "it" : "they"} can go. ${one ? "If you changed it, it stays." : "Any tab you changed stays."}`;
}

export function askRemoval(count: number): string {
  return count === 1 ? "Remove the old bank tab too?" : `Remove the ${String(count)} old bank tabs too?`;
}

/** What the next press of Organize does with them. Without an answer they stay, and that is said. */
export function describeRemovalAnswer(answer: "yes" | "no" | "", count: number): string {
  const one = count === 1;
  if (answer === "yes") return one ? "It goes only once a backup is made." : "They go only once a backup is made.";
  if (answer === "no")
    return `${one ? "It stays" : "They stay"} in your sheet. You can remove ${one ? "it" : "them"} another time.`;
  return `${one ? "It stays" : "They stay"} unless you choose Yes.`;
}

/** Enough names to find them by; a longer list would hide the rest of the answer. */
const NAMED = 8;

function describeKept(kept: readonly string[]): string {
  if (kept.length === 0) return "";
  const more = kept.length - NAMED;
  const names = `${kept.slice(0, NAMED).join(", ")}${more > 0 ? ` and ${String(more)} more` : ""}`;
  return ` ${countOf(kept.length, "bank tab", "bank tabs")} stayed: ${names}. A tab stays when it was changed, when something else in your sheet uses it, or when the archive has no page for it. You can delete ${kept.length === 1 ? "it" : "them"} yourself in Google Sheets.`;
}

function describeRemoved(removed: number): string {
  return removed === 0
    ? ""
    : ` ${countOf(removed, "old bank tab was", "old bank tabs were")} removed. ${removed === 1 ? "Its page is" : "Their pages are"} in your statement archive.`;
}

/** What came of removing the old bank tabs. The records were never part of it, and a failure says so. */
export function describeBankTabs(outcome: BankTabsOutcome): Message | null {
  switch (outcome.status) {
    case "superseded":
      return null;
    case "removed": {
      const body = `${describeRemoved(outcome.removed)}${describeKept(outcome.kept)}`.trim();
      return body === "" ? null : { good: true, title: "Your sheet is tidy", body };
    }
    case "waiting":
      return {
        good: false,
        title: "The old bank tabs are still there",
        body: `They are removed only once ${outcome.for === "archive" ? "your statement archive is complete" : "a backup was made"}, so none was removed.`,
      };
    case "unknown":
      return {
        good: false,
        uncertain: true,
        title: "The removal is not confirmed",
        body: `${describeRemoved(outcome.removed)} Google did not confirm that the old bank tabs were removed. Your records are not affected. Organize again to check and continue.`.trim(),
      };
    case "failed":
      return {
        good: false,
        title: "The old bank tabs are still there",
        body: `${describeRemoved(outcome.removed)} ${describeConnect({ status: "call-failed", failure: outcome.failure }).body} Your records are not affected.`.trim(),
      };
  }
}
