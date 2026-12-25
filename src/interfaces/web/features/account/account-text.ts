import type {
  ConnectOutcome,
  SignInFailure,
  RestoreOutcome,
  SheetStatus,
  TidyOutcome,
  VerifyOutcome,
} from "../../../../applications/session/session-model";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { formatDateLong, formatMonthYear } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";
import { signInFailed } from "../../presentation/google-text";

export interface Message {
  readonly good: boolean;
  /** Nobody can say yet what the action did: it is shown as an unknown outcome, never as a failure or a success. */
  readonly uncertain?: boolean;
  readonly title: string;
  readonly body: string;
}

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
const notSignedIn = (reason: SignInFailure): Message => ({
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
      return {
        good: (outcome.preservedTabs ?? 0) === 0,
        title: outcome.preservedTabs ? "Organized; some tabs need review" : "Spreadsheet organized",
        body: `The portfolio summary, ${countOf(outcome.months, "bank tab")} and any enabled work expenses view were rebuilt, formatted and ordered. Saved records were preserved.${outcome.consolidatedTabs ? ` ${countOf(outcome.consolidatedTabs, "verified duplicate tab was", "verified duplicate tabs were")} consolidated.` : ""}${outcome.preservedTabs ? ` ${countOf(outcome.preservedTabs, "unrecognised tab was", "unrecognised tabs were")} preserved for review.` : ""}${rest}`,
      };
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
