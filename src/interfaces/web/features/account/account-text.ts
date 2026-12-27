import type {
  RestoreOutcome,
  SheetStatus,
  TidyOutcome,
  VerifyOutcome,
} from "../../../../applications/session/session-model";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { formatDateLong, formatMonthYear } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";
import { type Message, notSignedIn } from "./connect-text";
import { describeFolder } from "./folder-text";

/**
 * An action that threw: it may have reached Google (a restore may already have written), so the result is unknown
 * and the person checks before trying again, never retries blindly.
 */
export const UNCONFIRMED: Message = {
  good: false,
  uncertain: true,
  title: "Something went wrong",
  body: saveText.deviceRestore.lost,
};

export function describeRestore(outcome: RestoreOutcome): Message {
  if (outcome.status === "sign-in-failed") return notSignedIn(outcome.reason);
  return {
    good: outcome.status === "restored" || outcome.status === "not-needed",
    ...(isUncertainSave(outcome) ? { uncertain: true } : {}),
    title: saveText.deviceRestore.title[outcome.status],
    body: saveText.deviceRestore.text(outcome),
  };
}

export const SHEET_TEXT: Readonly<Record<SheetStatus, string>> = {
  unchecked: "Not checked in this visit",
  ok: "Healthy: every record passed its checks",
  missing: "Cannot be opened",
  emptied: "Holds no statements",
  damaged: "Records failed their checks",
  "update-required": "Update FolioDash to open this history",
  "not-a-ledger": "Not a FolioDash sheet",
};

/** What the history check says: how many months rebuild exactly, and, plainly, which cannot be checked or do not match. */
export function describeVerify(outcome: VerifyOutcome): Message {
  switch (outcome.status) {
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "needs-attention":
      return { good: false, title: "Your Google Sheet needs attention", body: outcome.message };
    case "failed":
      return { good: false, title: "Could not check", body: outcome.message };
    case "checked": {
      const { report } = outcome;
      if (report.months === 0) return { good: true, title: "Nothing to check yet", body: "No months are saved yet." };
      const { dense } = outcome;
      const unit = dense ? "statement" : "month";
      const format = dense ? formatDateLong : formatMonthYear;
      const lines: string[] = [];
      if (report.differing.length > 0)
        lines.push(`Saved figures differ from the source on ${report.differing.map(format).join(", ")}.`);
      if (report.unreadable.length > 0)
        lines.push(`Saved bank statements could not be read for ${report.unreadable.map(format).join(", ")}.`);
      if (report.withoutStatement > 0) {
        lines.push(
          `${countOf(report.withoutStatement, `${unit} has`, `${unit}s have`)} no attached bank statement. This can happen with manual entry, older entries or a device-copy restoration. ${report.withoutStatement === 1 ? `That ${unit} cannot` : `Those ${unit}s cannot`} be replayed from a bank document; the saved records still pass validation.`,
        );
      }
      const clean = report.differing.length === 0 && report.unreadable.length === 0;
      const everything = clean && report.withoutStatement === 0;
      const noSources = report.withoutStatement === report.months;
      return {
        good: clean,
        title: everything
          ? "Your whole history can be rebuilt"
          : clean
            ? noSources
              ? "Saved records are valid"
              : "What can be checked, matches"
            : "Something does not match",
        body: [
          ...(noSources
            ? []
            : [
                `Replayed ${String(report.matching)} of ${countOf(report.months, unit)} exactly from attached bank statements.`,
              ]),
          ...lines,
        ].join(" "),
      };
    }
  }
}

export function describeTidy(outcome: TidyOutcome): Message {
  switch (outcome.status) {
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "needs-attention":
      return { good: false, title: "Your Google Sheet needs attention", body: outcome.message };
    case "failed":
      return { good: false, title: "Organization not confirmed", body: outcome.message };
    case "tidied": {
      const rest =
        outcome.withoutStatement > 0
          ? ` ${countOf(outcome.withoutStatement, "month has", "months have")} no kept statement, so there is no tab for ${outcome.withoutStatement === 1 ? "it" : "them"}.`
          : "";
      const organized: Message = {
        good: (outcome.preservedTabs ?? 0) === 0,
        title: outcome.preservedTabs ? "Organized; some tabs need review" : "Your data is organized",
        body: `The portfolio summary, ${countOf(outcome.months, "bank tab")} and any enabled work expenses view were rebuilt, formatted and ordered. Saved records were preserved.${outcome.consolidatedTabs ? ` ${countOf(outcome.consolidatedTabs, "verified duplicate tab was", "verified duplicate tabs were")} consolidated.` : ""}${outcome.preservedTabs ? ` ${countOf(outcome.preservedTabs, "unrecognized tab was", "unrecognized tabs were")} preserved for review.` : ""}${rest}`,
      };
      const folder = outcome.folder === undefined ? null : describeFolder(outcome.folder);
      if (folder === null) return organized;
      const body = `${organized.body} ${folder.body}`;
      // The tabs were organized either way, so a move that did not succeed is told after that and never instead of it.
      return folder.good ? { ...organized, body } : { ...folder, title: `Organized. ${folder.title}`, body };
    }
  }
}

/** From this many tabs the workbook is worth watching: a full Organize runs in several groups. */
export const MANY_TABS = 150;

/** The workbook's size, so a growing history is noticed long before it causes a failure. */
export function describeTabCount(tabs: number): string {
  const size = `Your workbook has ${countOf(tabs, "tab")}.`;
  if (tabs < MANY_TABS) return size;
  return `${size} A long history is organized in groups. Google's own limit on tabs is not confirmed here, so keep an eye on this number.`;
}
