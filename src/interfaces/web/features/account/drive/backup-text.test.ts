import { describe, expect, it } from "vitest";
import type { Backup, BackupPlace } from "../../../../../applications/session/backup-model";
import type { SessionState } from "../../../../../applications/session/session-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { describeTidy } from "../account-text";
import {
  describeBackup,
  describeBackupOutcome,
  describeBackupPlan,
  describeBackupRestore,
  describeBackups,
  describeReplacing,
} from "./backup-text";
import { describeSafety } from "../safety-text";

const made = (day: number, hour = 12): number => new Date(2026, 11, day, hour).getTime();
const backup = (change: Partial<Backup>): Backup => ({
  id: "a",
  made: made(21),
  kind: "regular",
  statements: 248,
  last: null,
  ...change,
});
const kept = (...backups: readonly Backup[]): BackupPlace => ({
  status: "kept",
  settings: { every: "week", keep: 8 },
  backups,
});
const state = (change: Partial<SessionState>): SessionState => ({
  mode: "online",
  ledger: EMPTY_LEDGER,
  workbook: { id: "synthetic", url: "https://example.test/a" },
  syncedAt: 0,
  sheet: "ok",
  trailingRows: 0,
  ...change,
});

describe("what is said about backups", () => {
  it("names each one so that two are never confused", () => {
    const first = backup({});
    const second = backup({ id: "b", made: made(21, 9), kind: "before", statements: 1 });
    expect(describeBackup(first, [first])).toBe("21 Dec 2026");
    expect(describeBackup(second, [first, second])).toBe("21 Dec 2026 at 09:00, before a change");
    expect(describeBackup(backup({ kind: "aside" }), [])).toContain("a restore replaced");
  });
  it("says what there is to go back to", () => {
    expect(describeBackups(undefined)).toContain("connected");
    expect(describeBackups({ status: "none" })).toContain("Organize your data");
    expect(describeBackups(kept(backup({ kind: "aside" })))).toContain("no backups yet");
    expect(describeBackups(kept(backup({})))).toBe("The last backup is from 21 December 2026, with 248 statements.");
  });
  it("announces them before organizing starts them, and only then", () => {
    const folder = { status: "none" } as const;
    expect(describeBackupPlan(state({ folder, backups: { status: "none" } }))).toContain("every week");
    expect(describeBackupPlan(state({ folder }))).toBeNull();
    expect(describeBackupPlan(state({ backups: { status: "none" } }))).toBeNull();
    expect(describeBackupPlan(state({ folder, backups: kept() }))).toBeNull();
  });
  it("says what happens to the sheet in use before the person agrees", () => {
    expect(describeReplacing(248, state({}))).toContain("you can go back to it");
    expect(describeReplacing(248, state({}))).toContain("This backup holds 248 statements.");
    expect(describeReplacing(1, state({}))).toContain("holds 1 statement.");
    expect(describeReplacing(248, state({ sheet: "damaged" }))).toContain("set aside");
    expect(describeReplacing(248, state({ sheet: "missing" }))).not.toContain("current sheet");
  });
  it("tells a restore that changed nothing from one nobody can answer for", () => {
    expect(describeBackupRestore({ status: "restored", statements: 2 })).toMatchObject({ good: true });
    expect(describeBackupRestore({ status: "unknown" })).toMatchObject({ good: false, uncertain: true });
    for (const status of ["superseded", "unresolved-save"] as const)
      expect(describeBackupRestore({ status }).body).toContain("Nothing was changed");
    expect(describeBackupRestore({ status: "sign-in-failed", reason: "closed" }).title).toBe("Not signed in");
    for (const problem of ["refused", "unreachable", "unconfirmed", "damaged"] as const)
      expect(describeBackupRestore({ status: "failed", problem }).body).toContain("Your sheet was not changed");
  });
  it("speaks of a backup made while organizing, and never hides one that failed", () => {
    expect(describeBackupOutcome({ status: "kept", made: false })).toBeNull();
    expect(describeBackupOutcome({ status: "superseded" })).toBeNull();
    const tidied = { status: "tidied", months: 2, withoutStatement: 0 } as const;
    expect(describeTidy({ ...tidied, backup: { status: "kept", made: true } })).toMatchObject({ good: true });
    expect(describeTidy({ ...tidied, backup: { status: "failed", problem: "refused" } })).toMatchObject({
      good: false,
      title: "Organized. No backup was made",
    });
  });
  it("points to a backup when the sheet cannot be used, and only when there is one", () => {
    for (const sheet of ["missing", "emptied", "damaged", "not-a-ledger"] as const) {
      expect(describeSafety(state({ sheet, backups: kept(backup({})) }), 0, false).more).toContain("under Backups");
      expect(describeSafety(state({ sheet, backups: kept() }), 0, false).more).not.toContain("Backups");
    }
  });
});
