import type { RestoreOutcome } from "../../../../../applications/session/session-model";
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

/** Writing the device copy back to Google when the spreadsheet is gone or emptied, with the person's consent. */
export class SessionRestore {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly sync: SessionSync;
  private readonly features: SessionFeatures;

  constructor(core: SessionCore, access: SessionAccess, sync: SessionSync, features: SessionFeatures) {
    this.core = core;
    this.access = access;
    this.sync = sync;
    this.features = features;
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
        message: "Check the unresolved expense save or recovery before restoring the workbook.",
      };
    if (ledger.snapshots.length === 0 && !hasExpenses) return { status: "nothing-to-restore" };
    if (sheet !== "missing" && sheet !== "emptied") return { status: "not-needed" };
    if (hasDenseHistory(ledger) && !this.core.deps.allowDenseWrites)
      return {
        status: "failed",
        message:
          "This version can view your dated device copy. Restoring it requires a version with dated recovery enabled. Keep this device copy.",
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
          message: "The account changed during recovery. Check the original workbook before another attempt.",
        };
      if (ensured === null || ensured.status !== "ready")
        return {
          status: "failed",
          message:
            "A recovery workbook could not be confirmed. Preserve your expense backup and reconnect before retrying.",
        };
      if (!this.features.expenses.prepareWorkbookRecovery(ensured.workbook.id))
        return {
          status: "failed",
          message:
            "An expense operation is still running. Preserve your backup and check its outcome before continuing recovery.",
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
            message: `The workbook connection is ready. ${restored.message} Expense recovery is not confirmed.`,
          };
    }
    const deps: DirectDeps = {
      rest: this.core.deps.rest,
      newRevision: this.core.deps.newId,
      ...(this.core.deps.workbookIdentity === undefined ? {} : { workbookIdentity: this.core.deps.workbookIdentity }),
    };
    if (generation !== this.core.generation)
      return { status: "failed", message: "The account changed before recovery. Nothing was submitted." };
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
        message: "The account changed during recovery. Its outcome must be checked in the original workbook.",
      };
    if (result.status === "unknown")
      return {
        status: "unknown",
        message:
          "The restore may have been recorded. Reconnect and check the destination workbook before trying again.",
      };
    if (result.status === "stale")
      return {
        status: "failed",
        message: "The workbook changed before the restore was sent. Refresh it before trying again.",
      };
    if (result.status !== "restored") {
      return {
        status: "failed",
        message:
          result.status === "not-empty"
            ? "The spreadsheet already holds statements, so nothing was written."
            : "The spreadsheet could not be restored. Nothing on this device was changed.",
      };
    }
    if (sheet === "missing" && hasExpenses && !this.features.expenses.prepareWorkbookRecovery(result.workbook.id))
      return {
        status: "failed",
        message:
          "Portfolio figures were restored, but an expense operation is still running. Preserve your backup and check its outcome before continuing expense recovery.",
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
          message: `Your portfolio figures were restored. Expense recovery is not confirmed: ${restored.message} Keep your expense backup.`,
        };
    }
    if (generation === this.core.generation) this.sync.refreshFeatures();
    return { status: "restored", workbook: result.workbook };
  }
}
