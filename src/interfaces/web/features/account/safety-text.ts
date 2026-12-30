import type { SessionState } from "../../../../applications/session/session-model";
import { sheetsTitle } from "./drive/sheets-text";
import { countOf } from "../../presentation/count-text";
import { describeAge } from "./time-ago";

/** The answer to "Is my data safe?": what it says and the one thing the person can do about it. */
export interface Safety {
  /** `fine` is a check that passed, `know` is something to know, `act` needs the person. */
  readonly tone: "fine" | "know" | "act";
  readonly answer: string;
  readonly more: string;
  readonly action: "connect" | "reconnect" | "sync" | "restore";
}

const UNCHANGED = "The copy on this device is unchanged.";

/** Said beside a sheet that cannot be used, when there is a backup to go back to. */
const backupHint = (state: SessionState): string =>
  state.backups?.status === "kept" && state.backups.backups.length > 0
    ? " You can go back to a backup, under Backups below."
    : "";

/** A sheet that cannot be used, or null for one that passed or was not looked at in this visit. */
function troubleOf(state: SessionState, canRestore: boolean): Safety | null {
  const act = (answer: string, more: string): Safety => ({
    tone: "act",
    answer,
    more,
    action: "sync",
  });
  switch (state.sheet) {
    case "missing":
    case "emptied": {
      const lost = state.sheet === "missing";
      if (!canRestore)
        return act(
          lost ? "Your sheet cannot be opened" : "Your sheet is empty",
          `${lost ? "Google cannot open it" : "It holds no statements"}, and this device has no copy to restore.${backupHint(state)}`,
        );
      const statements = state.ledger.snapshots.length;
      const held = statements > 0 ? countOf(statements, "statement") : "your work expense history";
      return {
        tone: "act",
        answer: "Your sheet needs restoring",
        more: `${lost ? "Google cannot open it." : "It is empty."} This device still has ${held}, and nothing is written until you agree.${backupHint(state)}`,
        action: "restore",
      };
    }
    case "damaged":
      return act(
        "Your sheet needs attention",
        `Some of its records failed their checks. ${UNCHANGED}${backupHint(state)}`,
      );
    case "update-required":
      return act("FolioDash needs an update", `Your sheet was saved by a newer version. ${UNCHANGED}`);
    case "not-a-ledger":
      return act(
        "This is not a FolioDash sheet",
        `The sheet Google opened does not hold your records. ${UNCHANGED}${backupHint(state)}`,
      );
    case "unchecked":
    case "ok":
      return null;
  }
}

/** Never says that everything is checked unless the last look at Google passed. */
export function describeSafety(state: SessionState, now: number, canRestore: boolean): Safety {
  if (state.mode === "signed-out")
    return {
      tone: "know",
      answer: "Nothing is saved yet",
      more: "Connect Google to keep your records in a private spreadsheet in your own Drive.",
      action: "connect",
    };
  const trouble = troubleOf(state, canRestore);
  if (trouble !== null) return trouble;
  const age = state.syncedAt === null ? null : describeAge(now, state.syncedAt);
  const copy = (more: string, action: "sync" | "reconnect" = "sync"): Safety => ({
    tone: "know",
    answer: age === null ? "Not checked yet" : `Yes, as of ${age}`,
    more,
    action,
  });
  switch (state.connection) {
    case "reconnect":
      return copy("You are seeing the copy on this device. Reconnect to look for anything newer.", "reconnect");
    case "renewing":
      return copy("Renewing Google access with the account FolioDash remembers.");
    case "waiting":
      return copy(
        "You are seeing the copy on this device. Your next tap renews Google access, then looks for anything newer.",
      );
    case "offline":
      return copy("Google cannot be reached. You are seeing the copy on this device; checks resume by themselves.");
    case "connected":
    case undefined:
  }
  if (state.mode !== "online" || state.sheet !== "ok" || age === null)
    return copy("You are seeing the copy on this device while FolioDash looks for anything newer.");
  const twofold = sheetsTitle(state.sheets);
  if (twofold !== null)
    return {
      tone: state.sheets?.inTrash === true ? "act" : "know",
      answer: twofold,
      more: `Every record in the sheet this device uses passed its checks, ${age}. See below what to do.`,
      action: "sync",
    };
  const unfinished =
    state.trailingRows === 0
      ? ""
      : ` ${countOf(state.trailingRows, "unfinished row is", "unfinished rows are")} left out.`;
  return {
    tone: "fine",
    answer: "Yes, saved and checked",
    more: `Every record passed its checks, ${age}.${unfinished}`,
    action: "sync",
  };
}
