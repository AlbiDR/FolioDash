import type { ExpenseDiscardOutcome, ExpenseSaveOutcome } from "../../../../applications/session/expense-model";
import type { ExpenseCommand } from "../../../../core/expenses/work-expenses";
import { checkExpense, readExpenses, restoreExpenses, saveExpense } from "../../../../adapters/google/direct-expenses";
import { canonicalJson } from "../../../../core/integrity/canonical-json";
import { ExpenseSessionCore } from "./expense/expense-session-core";
import { holdsEveryCommand } from "../../../../core/integrity/known-commands";

type Request = Omit<ExpenseCommand, "id">;
const NOTHING_SENT = "The Google account or the copy on this device changed meanwhile, so nothing was sent.";

/** Feature-specific state: the shared Google connection is supplied by the app session. */
export class ExpenseSession extends ExpenseSessionCore {
  refresh(purpose: "read" | "background" = "read"): Promise<void> {
    if (this.refreshing !== null) return this.refreshing;
    const epoch = this.epoch;
    const refresh = this.load(purpose).catch(() => {
      if (epoch === this.epoch)
        this.set({
          ...this.current,
          ready: false,
          message:
            "Your expenses could not be checked with Google. Your backup and the copy on this device are kept. Connect and check again.",
        });
    });
    this.refreshing = refresh;
    void refresh.then(() => {
      if (this.refreshing === refresh) this.refreshing = null;
    });
    return refresh;
  }
  private async load(purpose: "read" | "background"): Promise<void> {
    if (this.busy) return;
    const sequence = ++this.sequence;
    const epoch = this.epoch;
    const access = await this.deps.access(purpose);
    if (epoch !== this.epoch || sequence !== this.sequence) return;
    if (!access.ok) {
      this.set({ ...this.current, ready: false, message: access.message });
      return;
    }
    if (this.workbookId !== null && this.workbookId !== access.workbook.id) this.forget();
    this.workbookId = access.workbook.id;
    const readEpoch = this.epoch;
    const result = await readExpenses(this.deps.rest, access.token, access.workbook.id, this.current.initialized);
    if (readEpoch !== this.epoch || sequence !== this.sequence) return;
    if (result.status === "ok") {
      if (!this.containsKnownHistory(result.commands)) {
        this.set({
          ...this.current,
          ready: false,
          message:
            "Your sheet lacks expenses that this device has, or shows them differently. The copy on this device is kept. Download a backup and check your sheet before you save again.",
        });
        return;
      }
      this.set({
        ...result,
        ready: true,
        cached: false,
        viewBehind: this.current.viewBehind,
        message: "",
        pending: this.pendingCommand !== null || this.pendingRestore !== null,
      });
      this.keep();
    } else if (result.status === "absent") {
      this.set({
        days: [],
        commands: [],
        conflicts: [],
        ready: true,
        initialized: false,
        message: "",
        pending: this.pendingCommand !== null || this.pendingRestore !== null,
        cached: false,
        viewBehind: this.current.viewBehind,
      });
      this.keep();
    } else this.set({ ...this.current, ready: false, message: result.message });
  }
  /**
   * The answer when Google could not be asked, so nothing was sent this time. While an earlier save or recovery is
   * unresolved it stays unknown: "not saved" would be read as being about that one, and would release it unchecked.
   */
  private refusal(message: string): ExpenseSaveOutcome {
    const unresolved = this.pendingCommand !== null || this.pendingRestore !== null;
    return { status: unresolved ? "unknown" : "not-saved", message };
  }
  /** With `checking`, the press asks only about an earlier save, so when none is left here nothing is sent. */
  async save(request: Request, checking = false): Promise<ExpenseSaveOutcome> {
    if (this.busy)
      return { status: "not-saved", message: "Your expenses are still being saved or checked. Wait a moment." };
    this.busy = true;
    this.sequence++;
    const epoch = this.epoch;
    try {
      if (this.pendingRestore !== null)
        return {
          status: "unknown",
          message: "An earlier restore of your expenses is not confirmed. Check it before you save a day.",
        };
      const access = await this.deps.access("write");
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message: "The Google account changed during the check. Go back to the first one to check this save.",
        };
      if (!access.ok) return this.refusal(access.message);
      if (this.workbookId !== null && this.workbookId !== access.workbook.id)
        return this.refusal("FolioDash is connected to another sheet now. Reload your expenses before you save.");
      this.workbookId = access.workbook.id;
      if (this.pendingCommand !== null) {
        const pending = this.pendingCommand;
        const result = await checkExpense(
          this.deps.rest,
          access.token,
          access.workbook.id,
          pending,
          this.current.initialized,
        );
        if (epoch !== this.epoch)
          return {
            status: "unknown",
            message: "The Google account changed. Go back to the first one and check your sheet before you save again.",
          };
        const accepted = this.accept(result);
        if (accepted.status === "saved") this.refreshView(access);
        if (accepted.status === "unknown") return accepted;
        // Checking a previous write never implicitly submits the currently edited form.
        if (
          canonicalJson({
            date: pending.date,
            amounts: pending.amounts,
            expectedRevision: pending.expectedRevision,
          }) !== canonicalJson(request)
        )
          return {
            status: "not-saved",
            message: "The earlier save is checked. Look at this day again before you save these other amounts.",
          };
        return accepted;
      }
      if (checking) return { status: "not-saved", message: "No earlier save is waiting to be checked." };
      if (!this.current.ready)
        return { status: "not-saved", message: "Your expenses have to be loaded and checked before you can save." };
      this.pendingCommand = { ...request, id: this.deps.newId() };
      this.keep();
      const result = await saveExpense(
        this.deps.rest,
        access.token,
        access.workbook.id,
        this.pendingCommand,
        this.current.initialized,
        this.deps.today?.(),
        () => epoch === this.epoch,
      );
      if (result.status === "cancelled") return { status: "not-saved", message: NOTHING_SENT };
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message:
            "The Google account changed during the save. Go back to the first one and check your sheet before you save again.",
        };
      const accepted = this.accept(result);
      if (accepted.status === "saved") this.refreshView(access);
      return accepted;
    } catch {
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message: "The Google account changed. Go back to the first one and check your sheet before you save again.",
        };
      this.set({
        ...this.current,
        pending: this.pendingCommand !== null,
        message: "The save could not be checked. Keep these amounts here and check again.",
      });
      this.keep();
      return { status: "unknown", message: this.current.message };
    } finally {
      this.busy = false;
    }
  }
  async checkPending(): Promise<ExpenseSaveOutcome> {
    if (this.pendingRestore !== null) return this.restoreBackup(this.pendingRestore);
    const pending = this.pendingCommand;
    if (pending === null) return { status: "not-saved", message: "No earlier save is waiting to be checked." };
    return this.save({ date: pending.date, amounts: pending.amounts, expectedRevision: pending.expectedRevision });
  }
  /**
   * Releases an unresolved save that the person has chosen to give up, but only once a fresh read shows Google does not
   * hold it. A request that still arrives later is a second version of that day, which the history already reports as
   * a conflict to resolve, so nothing is lost or silently doubled.
   */
  async discardPending(): Promise<ExpenseDiscardOutcome> {
    const pending = this.pendingCommand;
    if (this.busy) return { status: "kept", message: "Your expenses are still being saved or checked. Wait a moment." };
    if (pending === null) return { status: "kept", message: "No earlier save is waiting to be checked." };
    this.busy = true;
    this.sequence++;
    const epoch = this.epoch;
    try {
      const access = await this.deps.access("read");
      if (epoch !== this.epoch)
        return {
          status: "kept",
          message:
            "The Google account changed. Go back to the first one and check your sheet before you discard this save.",
        };
      if (!access.ok) return { status: "kept", message: access.message };
      if (this.workbookId !== null && this.workbookId !== access.workbook.id)
        return {
          status: "kept",
          message: "FolioDash is connected to another sheet now. Reload your expenses before you discard this save.",
        };
      const read = await readExpenses(this.deps.rest, access.token, access.workbook.id, this.current.initialized);
      if (epoch !== this.epoch)
        return {
          status: "kept",
          message:
            "The Google account changed. Go back to the first one and check your sheet before you discard this save.",
        };
      if (read.status !== "ok" && read.status !== "absent")
        return { status: "kept", message: `${read.message} The earlier save is kept.` };
      const commands = read.status === "ok" ? read.commands : [];
      if (commands.some((command) => command.id === pending.id))
        return {
          status: "kept",
          message: "The earlier save did reach your sheet. Press Check what happened to confirm it.",
        };
      if (!this.containsKnownHistory(commands))
        return {
          status: "kept",
          message: "Your sheet lacks expenses that this device has, so the earlier save is kept.",
        };
      this.pendingCommand = null;
      const days = read.status === "ok" ? read.days : [];
      this.set({
        ...this.current,
        ...(read.status === "ok" ? read : { days, commands: [], conflicts: [], initialized: false }),
        ready: true,
        cached: false,
        message: "",
        pending: this.pendingRestore !== null,
      });
      this.keep();
      return { status: "discarded", date: pending.date, amounts: pending.amounts, days };
    } catch {
      return { status: "kept", message: "Google could not be checked, so the earlier save is kept." };
    } finally {
      this.busy = false;
    }
  }
  async restoreBackup(text: string): Promise<ExpenseSaveOutcome> {
    const history = this.previewBackup(text);
    if (history === null)
      return { status: "not-saved", message: "This is not a complete backup of your expenses, or it is damaged." };
    if (this.pendingRestore === null && !holdsEveryCommand(history.commands, this.current.commands))
      return {
        status: "not-saved",
        message:
          "This backup lacks corrections that this device has. Download a backup of your expenses as they are now before you choose which one to restore.",
      };
    if (this.pendingRestore !== null) {
      const original = this.previewBackup(this.pendingRestore);
      if (original === null || canonicalJson(original.commands) !== canonicalJson(history.commands))
        return {
          status: "unknown",
          message: "An earlier restore of your expenses is not confirmed. Check it before you choose another backup.",
        };
    }
    if (this.busy || this.pendingCommand !== null)
      return {
        status: "not-saved",
        message: "An earlier save is not confirmed. Check it before you restore your expenses.",
      };
    this.busy = true;
    this.sequence++;
    const epoch = this.epoch;
    try {
      const access = await this.deps.access("write");
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message:
            "The Google account changed. Go back to the first one and check your sheet before you go on with the restore.",
        };
      if (!access.ok) return this.refusal(access.message);
      if (this.pendingRestore !== null && this.workbookId !== access.workbook.id)
        return {
          status: "unknown",
          message:
            "FolioDash is connected to another sheet now. Go back to the one you were restoring and check it before you go on.",
        };
      // Recovery may target a newly recreated workbook, but never merges with existing expense history.
      const before = await readExpenses(this.deps.rest, access.token, access.workbook.id);
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message: "The Google account changed during the restore. Go back to the first one and check your sheet.",
        };
      if (
        this.pendingRestore !== null &&
        !(before.status === "ok" && holdsEveryCommand(before.commands, history.commands))
      )
        return {
          status: "unknown",
          message:
            "The earlier restore is not confirmed yet. Keep the backup and check again. Nothing was sent a second time.",
        };
      // A failed preflight read has not submitted a recovery write.
      if (before.status !== "ok" && before.status !== "absent") return { status: "not-saved", message: before.message };
      this.workbookId = access.workbook.id;
      this.pendingRestore = text;
      this.keep();
      const result =
        before.status === "ok" && holdsEveryCommand(before.commands, history.commands)
          ? before
          : await restoreExpenses(
              this.deps.rest,
              access.token,
              access.workbook.id,
              history.commands,
              () => epoch === this.epoch,
            );
      if (result.status === "cancelled") return { status: "not-saved", message: NOTHING_SENT };
      if (epoch !== this.epoch)
        return {
          status: "unknown",
          message: "The Google account changed during the restore. Go back to the first one and check your sheet.",
        };
      if (result.status !== "ok") {
        if (result.status !== "unavailable") this.pendingRestore = null;
        this.set({ ...this.current, pending: this.pendingRestore !== null });
        this.keep();
        return {
          status: result.status === "unavailable" ? "unknown" : "not-saved",
          message: "message" in result ? result.message : "The restore of your expenses could not be confirmed.",
        };
      }
      this.workbookId = access.workbook.id;
      this.pendingRestore = null;
      const accepted = this.accept({ ...result, status: "saved" });
      if (accepted.status === "saved") this.refreshView(access);
      return accepted;
    } catch {
      if (epoch === this.epoch) {
        this.set({ ...this.current, pending: this.pendingRestore !== null });
        this.keep();
      }
      return {
        status: "unknown",
        message:
          "The restore of your expenses could not be confirmed. Keep the backup and check your sheet before you try again.",
      };
    } finally {
      this.busy = false;
    }
  }
}
