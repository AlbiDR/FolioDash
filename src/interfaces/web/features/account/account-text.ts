import type { RestoreOutcome, TidyOutcome, VerifyOutcome } from "../../../../applications/session/session-model";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { formatDateLong, formatMonthYear } from "../../../../core/values/iso-date";
import { describeArchiveOutcome } from "./drive/archive-text";
import { describeBackupOutcome } from "./drive/backup-text";
import { describeBankTabs } from "./drive/bank-tabs-text";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";
import { type Message, notSignedIn } from "./connect-text";
import { describeFolder } from "./drive/folder-text";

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
        lines.push(`The saved figures do not match the bank's file of ${report.differing.map(format).join(", ")}.`);
      if (report.unreadable.length > 0)
        lines.push(`Saved bank statements could not be read for ${report.unreadable.map(format).join(", ")}.`);
      if (report.withoutStatement > 0) {
        lines.push(
          `${countOf(report.withoutStatement, `${unit} has`, `${unit}s have`)} no bank file to compare with. That is normal for values you typed, for older ones and after a restore from this device. The saved records themselves passed their checks.`,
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
                `${String(report.matching)} of ${countOf(report.months, unit)} ${report.matching === 1 ? "matches" : "match"} the bank's file exactly.`,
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
      return { good: false, title: "Organizing is not confirmed", body: outcome.message };
    case "tidied": {
      const rest =
        outcome.withoutStatement > 0
          ? ` ${countOf(outcome.withoutStatement, "month has", "months have")} no bank file, so there is no page for ${outcome.withoutStatement === 1 ? "it" : "them"}.`
          : "";
      const organized: Message = {
        good: (outcome.preservedTabs ?? 0) === 0,
        title: outcome.preservedTabs ? "Organized, and some tabs need a look" : "Your data is organized",
        body: `The portfolio page${outcome.months === 0 ? "" : `, ${countOf(outcome.months, "bank tab")}`} and the work expenses page, if you use it, were made again and put in order. Your saved records are unchanged.${outcome.consolidatedTabs ? ` ${countOf(outcome.consolidatedTabs, "extra copy of a tab was", "extra copies of tabs were")} removed.` : ""}${outcome.preservedTabs ? ` ${countOf(outcome.preservedTabs, "tab looks like a copy, so FolioDash left it alone.", "tabs look like copies, so FolioDash left them alone.")}` : ""}${rest}`,
      };
      // The tabs were organized either way, so what did not succeed after that is told with it and never instead of it.
      return [
        outcome.folder === undefined ? null : describeFolder(outcome.folder),
        outcome.archive === undefined ? null : describeArchiveOutcome(outcome.archive),
        outcome.backup === undefined ? null : describeBackupOutcome(outcome.backup),
        outcome.bankTabs === undefined ? null : describeBankTabs(outcome.bankTabs),
      ].reduce<Message>((told, next) => {
        if (next === null) return told;
        const body = `${told.body} ${next.body}`;
        return next.good || !told.good ? { ...told, body } : { ...next, title: `Organized. ${next.title}`, body };
      }, organized);
    }
  }
}
