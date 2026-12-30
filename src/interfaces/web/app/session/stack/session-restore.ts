import type { RestoreOutcome } from "../../../../../applications/session/session-model";
import type { RestoreBackupOutcome } from "../../../../../applications/session/backup-model";
import { DEFAULT_IDENTITY } from "../../../../../adapters/google/google-workbook";
import { checkSheet } from "../../../../../adapters/google/workbook/backups";
import { restoreBackup } from "../../../../../adapters/google/workbook/backup-restore";
import { deviceToday } from "../local-date";
import type { SessionBackups } from "./session-backups";
import {
  type DirectDeps,
  ensureWorkbook,
  refreshView,
  restoreDirect,
} from "../../../../../adapters/google/direct-ledger";
import { hasDenseHistory } from "../../../../../core/portfolio/ledger";
import { WRITE_MINIMUM_MILLISECONDS } from "./session-policy";
import type { SessionAccess } from "./session-access";
import type { SessionCore, SessionFeatures } from "./session-core";
import type { SessionSync } from "./session-sync";

/** Putting a backup or this device's copy in the place of the spreadsheet, with the person's consent. */
export class SessionRestore {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly sync: SessionSync;
  private readonly backups: SessionBackups;
  private readonly features: SessionFeatures;

  constructor(
    core: SessionCore,
    access: SessionAccess,
    sync: SessionSync,
    backups: SessionBackups,
    features: SessionFeatures,
  ) {
    this.core = core;
    this.access = access;
    this.sync = sync;
    this.backups = backups;
    this.features = features;
  }

  /**
   * Puts a backup in the place of the sheet, after the person confirmed. The sheet in use is kept in the Backups folder, and
   * every device that opens it is led to the restored one.
   */
  restoreBackup(backupId: string): Promise<RestoreBackupOutcome> {
    return this.backups.alone(async () => {
      const { workbook, sheet, pendingRevision } = this.core.current;
      const { generation } = this.core;
      const { expenses, checkpoints } = this.features;
      if (expenses.state.pending || checkpoints.state.pending.length > 0 || (pendingRevision ?? null) !== null)
        return { status: "unresolved-save" };
      const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
      if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
      const current = (): boolean =>
        generation === this.core.generation && this.core.current.workbook?.id === workbook?.id;
      const shelf = await this.backups.fresh(signed.token);
      if (!current()) return { status: "superseded" };
      if (typeof shelf === "string") return { status: "failed", problem: shelf };
      // Only a copy this app made, checked and still lists can take the place of the sheet.
      if (!shelf.backups.some((entry) => entry.id === backupId)) return { status: "failed", problem: "refused" };
      const { rest, newId, now, workbookIdentity } = this.core.deps;
      const held = workbook !== null && sheet === "ok" ? await checkSheet(rest, signed.token, workbook.id) : "damaged";
      if (!current()) return { status: "superseded" };
      const result = await restoreBackup(rest, signed.token, workbookIdentity ?? DEFAULT_IDENTITY, {
        backupId,
        current: workbook,
        held: typeof held === "string" ? null : held,
        shelfId: shelf.folderId,
        run: newId(),
        day: deviceToday(now()),
      });
      if (generation !== this.core.generation) return { status: "unknown" };
      if (result.status === "failed") return result;
      // An unclear end is settled by looking: the old sheet either still works or leads to the restored one.
      const next = result.status === "restored" ? result.workbook : workbook;
      if (next !== null)
        await this.sync.load(next, signed.token, false, generation, next.id === workbook?.id ? null : "replaced");
      if (generation !== this.core.generation) return { status: "unknown" };
      await this.backups.fresh(signed.token);
      if (result.status === "restored") return { status: "restored", statements: result.statements };
      const { workbook: after, ledger } = this.core.current;
      return after !== null && after.id !== workbook?.id
        ? { status: "restored", statements: ledger.snapshots.length }
        : { status: "unknown" };
    });
  }

  /**
   * Re-creates the spreadsheet, or refills an empty one, from this device's copy.
   * It only runs after the person confirms, and it never mixes two histories.
   */
  async restoreFromDevice(): Promise<RestoreOutcome> {
    const generation = this.core.generation;
    const { ledger, sheet, workbook } = this.core.current;
    const expenseBackup = this.features.expenses.exportBackup();
    const hasExpenses = this.features.expenses.state.commands.length > 0;
    if (this.features.expenses.state.pending)
      return {
        status: "failed",
        message:
          "An earlier save or restore of your expenses is not confirmed. Check it before you restore your sheet.",
      };
    if (ledger.snapshots.length === 0 && !hasExpenses) return { status: "nothing-to-restore" };
    if (sheet !== "missing" && sheet !== "emptied") return { status: "not-needed" };
    if (hasDenseHistory(ledger) && !this.core.deps.allowDenseWrites)
      return {
        status: "failed",
        message: "This version of FolioDash can show the copy on this device but cannot restore it. Keep the copy.",
      };
    const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (ledger.snapshots.length === 0) {
      const ensured =
        sheet === "missing"
          ? await ensureWorkbook(this.core.deps.rest, signed.token, this.core.deps.workbookIdentity)
          : workbook === null
            ? null
            : { status: "ready" as const, workbook, created: false };
      if (generation !== this.core.generation)
        return {
          // A missing sheet means a recovery workbook may already have been created in the original account.
          status: sheet === "missing" ? "unknown" : "failed",
          message:
            "The Google account changed during the restore. Go back to the first one and check your sheet before you try again.",
        };
      if (ensured === null || ensured.status !== "ready")
        return {
          status: "failed",
          message:
            "FolioDash could not confirm the sheet to restore into. Keep the backup of your expenses and reconnect before you try again.",
        };
      if (!this.features.expenses.prepareWorkbookRecovery(ensured.workbook.id))
        return {
          status: "failed",
          message:
            "Your expenses are still being saved or checked. Keep your backup, and check what happened before you go on with the restore.",
        };
      this.access.keep(ensured.workbook, ledger);
      this.core.set({
        ...this.core.current,
        mode: "online",
        workbook: ensured.workbook,
        sheet: "ok",
        syncedAt: this.core.deps.now(),
      });
      const restored = await this.features.expenses.restoreBackup(expenseBackup);
      if (generation === this.core.generation) this.sync.refreshFeatures();
      return restored.status === "saved"
        ? { status: "restored", workbook: ensured.workbook }
        : {
            status: restored.status === "unknown" ? "unknown" : "failed",
            message: `Your sheet is connected. ${restored.message} The restore of your expenses is not confirmed.`,
          };
    }
    const deps: DirectDeps = {
      rest: this.core.deps.rest,
      newRevision: this.core.deps.newId,
      ...(this.core.deps.workbookIdentity === undefined ? {} : { workbookIdentity: this.core.deps.workbookIdentity }),
    };
    if (generation !== this.core.generation)
      return { status: "failed", message: "The Google account changed before the restore. Nothing was sent." };
    const result = await restoreDirect(
      deps,
      signed.token,
      ledger,
      sheet === "emptied" ? workbook : null,
      this.core.deps.allowDenseWrites,
    );
    if (generation !== this.core.generation)
      return {
        status: "unknown",
        message:
          "The Google account changed during the restore. Go back to the first one and check what happened in your sheet.",
      };
    if (result.status === "unknown")
      return {
        status: "unknown",
        message: "Your data may already be restored. Reconnect and check your sheet before you try again.",
      };
    if (result.status === "stale")
      return {
        status: "failed",
        message: "Your sheet changed before the restore was sent. Reload it before you try again.",
      };
    if (result.status !== "restored") {
      return {
        status: "failed",
        message:
          result.status === "not-empty"
            ? "Your sheet already holds statements, so nothing was written."
            : "Your sheet could not be restored. Nothing on this device was changed.",
      };
    }
    if (sheet === "missing" && hasExpenses && !this.features.expenses.prepareWorkbookRecovery(result.workbook.id))
      return {
        status: "failed",
        message:
          "Your portfolio figures were restored, but your expenses are still being saved or checked. Keep your backup, and check what happened before you restore them.",
      };
    this.access.keep(result.workbook, result.ledger);
    this.core.set({
      mode: "online",
      ledger: result.ledger,
      workbook: result.workbook,
      syncedAt: this.core.deps.now(),
      sheet: "ok",
      trailingRows: 0,
    });
    // The device copy holds figures only, so a restored sheet has no stored bank statements; the health check says so.
    await refreshView(this.core.deps.rest, signed.token, result.workbook.id, result.ledger);
    if (sheet === "missing" && hasExpenses) {
      const restored = await this.features.expenses.restoreBackup(expenseBackup);
      if (restored.status !== "saved")
        return {
          status: restored.status === "unknown" ? "unknown" : "failed",
          message: `Your portfolio figures were restored. The restore of your expenses is not confirmed: ${restored.message} Keep your expense backup.`,
        };
    }
    if (generation === this.core.generation) this.sync.refreshFeatures();
    return { status: "restored", workbook: result.workbook };
  }
}
