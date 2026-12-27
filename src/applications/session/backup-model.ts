import type { IsoDate } from "../../core/values/iso-date";

/** How often FolioDash copies the sheet by itself, when it is opened and a copy is due. */
export type BackupEvery = "week" | "month" | "off";
export const BACKUP_KEEPS = [4, 8, 12] as const;
export type BackupKeep = (typeof BACKUP_KEEPS)[number];

export interface BackupSettings {
  readonly every: BackupEvery;
  /** How many regular backups stay. The ones made before a change have a limit of their own. */
  readonly keep: BackupKeep;
}
export const DEFAULT_BACKUP_SETTINGS: BackupSettings = { every: "week", keep: 8 };

/** Why a copy exists: its turn came, a change that is hard to undo followed, or a restore put the sheet aside. */
export type BackupKind = "regular" | "before" | "aside";

/** A copy whose records were read back and passed their checks. */
export interface Backup {
  readonly id: string;
  /** When Google made it, in milliseconds since 1970. */
  readonly made: number;
  readonly kind: BackupKind;
  readonly statements: number;
  /** The newest statement in it, or null when it holds none. */
  readonly last: IsoDate | null;
}

export type BackupProblem = "refused" | "unreachable" | "unconfirmed" | "damaged";

export type BackupPlace =
  /** No place for backups was made yet. */
  | { readonly status: "none" }
  | {
      readonly status: "kept";
      readonly settings: BackupSettings;
      /** Newest first. */
      readonly backups: readonly Backup[];
      /** Why the last attempt of this visit made none. */
      readonly problem?: BackupProblem;
    };

/** What came of making a backup. */
export type BackupOutcome =
  /** `made` is false when the newest one already holds everything. */
  | { readonly status: "kept"; readonly made: boolean }
  | { readonly status: "superseded" }
  | { readonly status: "failed"; readonly problem: BackupProblem };

export type RestoreBackupOutcome =
  | { readonly status: "restored"; readonly statements: number }
  | { readonly status: "superseded" }
  | { readonly status: "sign-in-failed"; readonly reason: "denied" | "closed" | "blocked" | "timeout" | "unavailable" }
  /** A save whose outcome is not known would be lost sight of. */
  | { readonly status: "unresolved-save" }
  /** Known to have changed nothing. */
  | { readonly status: "failed"; readonly problem: BackupProblem }
  /** The restore had begun when an answer was lost. Looking again finishes it or shows that nothing changed. */
  | { readonly status: "unknown" };

export const DAY = 86_400_000;
const EVERY: Readonly<Record<BackupEvery, number>> = { week: 7 * DAY, month: 30 * DAY, off: Infinity };
/** The backups made before a change that is hard to undo. */
export const KEEP_BEFORE = 5;

/** Whether a regular backup is due. Any checked copy of the live sheet counts, whatever it was made for. */
export function backupDue(settings: BackupSettings, backups: readonly Backup[], now: number): boolean {
  const newest = backups
    .filter((entry) => entry.kind !== "aside")
    .reduce((latest, entry) => Math.max(latest, entry.made), -Infinity);
  return settings.every !== "off" && now - newest >= EVERY[settings.every];
}

/** The backups past their limit, oldest ones. A sheet a restore put aside is never among them. */
export function surplusBackups(settings: BackupSettings, backups: readonly Backup[]): readonly Backup[] {
  const past = (kind: BackupKind, limit: number): readonly Backup[] =>
    backups
      .filter((entry) => entry.kind === kind)
      .toSorted((left, right) => right.made - left.made)
      .slice(limit);
  return [...past("regular", settings.keep), ...past("before", KEEP_BEFORE)];
}
