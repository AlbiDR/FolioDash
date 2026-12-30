import type {
  Backup,
  BackupOutcome,
  BackupPlace,
  BackupProblem,
  RestoreBackupOutcome,
} from "../../../../../applications/session/backup-model";
import type { SessionState } from "../../../../../applications/session/session-model";
import { countOf } from "../../../presentation/count-text";
import { type Message, notSignedIn } from "../connect-text";

const dayOf = (made: number): string =>
  new Date(made).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
/** The day in a list, where a phone has no room for the whole month. */
const shortDayOf = (made: number): string =>
  new Date(made)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    .replace("Sept", "Sep");
const timeOf = (made: number): string =>
  new Date(made).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const KIND = { regular: "", before: ", before a change", aside: ", the sheet a restore replaced" } as const;

/** One backup in the list. How many statements it holds is said once it is chosen, where there is room. The time is said only where two were made on one day. */
export function describeBackup(backup: Backup, all: readonly Backup[]): string {
  const day = dayOf(backup.made);
  const alone = all.every((other) => other === backup || dayOf(other.made) !== day);
  return `${shortDayOf(backup.made)}${alone ? "" : ` at ${timeOf(backup.made)}`}${KIND[backup.kind]}`;
}

/** The first line of the row: what there is to go back to. */
export function describeBackups(place: BackupPlace | undefined): string {
  if (place === undefined) return "FolioDash looks for your backups once your Google Sheet is connected.";
  if (place.status === "none")
    return "There are no backups yet. They begin when your sheet is in its folder, which Organize your data does.";
  const newest = place.backups.find((entry) => entry.kind !== "aside");
  return newest === undefined
    ? "There are no backups yet. The first one is made by itself."
    : `The last backup is from ${dayOf(newest.made)}, with ${countOf(newest.statements, "statement")}.`;
}

/** What Organize will start, for a sheet that is not in the folder yet. */
export function describeBackupPlan(state: SessionState): string | null {
  if (state.backups?.status !== "none" || state.folder === undefined || state.folder.status === "inside") return null;
  return "From then on, a backup is made every week.";
}

const PROBLEM: Readonly<Record<BackupProblem, string>> = {
  refused: "Google refused it. Your Google Drive may be full, or FolioDash may need you to reconnect.",
  unreachable: "Google could not be reached.",
  unconfirmed: "Google did not confirm that it is complete.",
  damaged: "Its records failed their checks.",
};

/** A backup that was due or asked for and could not be made. Older ones stay. */
export function describeBackupProblem(problem: BackupProblem): string {
  return `${PROBLEM[problem]} Your records and your older backups are not affected.`;
}

export function describeBackupOutcome(outcome: BackupOutcome): Message | null {
  switch (outcome.status) {
    case "superseded":
      return null;
    case "failed":
      return { good: false, title: "No backup was made", body: describeBackupProblem(outcome.problem) };
    case "kept":
      return outcome.made
        ? { good: true, title: "Your backup is ready", body: "A backup was made and checked." }
        : null;
  }
}

export const SETTINGS_NOT_KEPT: Message = {
  good: false,
  title: "Your choice was not saved",
  body: "Google did not confirm it, so the backups go on as before. Try again shortly.",
};

/** What happens to the sheet in use, said before the person agrees. */
export function describeReplacing(statements: number, state: SessionState): string {
  const after = `This backup holds ${countOf(statements, "statement")}. Anything saved after it was made is not in it, work expenses included.`;
  if (state.sheet === "missing") return after;
  return `${after} ${
    state.sheet === "ok"
      ? "Your current sheet is kept in the Backups folder, so you can go back to it."
      : "Your current sheet is set aside in the Backups folder."
  }`;
}

/** The question's own line: which backup it is. */
export function describeTaking(made: number, state: SessionState): string {
  return state.sheet === "missing"
    ? `The copy of ${dayOf(made)} becomes your sheet.`
    : `Your sheet is replaced by the copy of ${dayOf(made)}.`;
}

export function describeBackupRestore(outcome: RestoreBackupOutcome): Message {
  switch (outcome.status) {
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "restored":
      return {
        good: true,
        title: "Your backup was restored",
        body: `Your sheet holds ${countOf(outcome.statements, "statement")}, and every record was checked. Your other devices follow by themselves.`,
      };
    case "superseded":
      return {
        good: false,
        title: "Not restored",
        body: "The account or the sheet changed in the meantime. Nothing was changed.",
      };
    case "unresolved-save":
      return {
        good: false,
        title: "Not restored",
        body: "An earlier save still needs checking. Check it first, then restore. Nothing was changed.",
      };
    case "failed":
      return { good: false, title: "Not restored", body: `${PROBLEM[outcome.problem]} Your sheet was not changed.` };
    case "unknown":
      return {
        good: false,
        uncertain: true,
        title: "The restore is not confirmed",
        body: "Google did not say whether it was finished. Sync first: FolioDash then opens the right sheet. Do not restore again before that.",
      };
  }
}
