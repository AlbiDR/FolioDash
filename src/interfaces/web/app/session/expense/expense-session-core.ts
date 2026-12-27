import type { ExpenseSaveOutcome } from "../../../../../applications/session/expense-model";
import type { ExpenseCommand } from "../../../../../core/expenses/work-expenses";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { ExpenseCache } from "../../../../../adapters/browser/storage/expense-cache";
import { refreshExpenseView } from "../../../../../adapters/google/direct-expenses";
import type { RestClient } from "../../../../../adapters/google/rest";
import type { Workbook } from "../../../../../applications/session/session-model";
import { ViewTurns } from "../stack/view-turns";
import { holdsEveryCommand } from "../../../../../core/integrity/known-commands";
import {
  decodeExpenseBackup,
  encodeExpenseBackup,
  type ExpenseHistory,
  parseExpenseHistory,
} from "../../../../../core/expenses/expense-history";

export interface ExpenseSessionState extends ExpenseHistory {
  readonly ready: boolean;
  readonly initialized: boolean;
  readonly message: string;
  readonly pending: boolean;
  readonly cached: boolean;
  /** The records are saved, but the readable tab was last known not to show them. Never a doubt about a save. */
  readonly viewBehind: boolean;
}
type Access =
  | { readonly ok: true; readonly token: string; readonly workbook: Workbook }
  | { readonly ok: false; readonly message: string };

/** The state of the expense session and the bookkeeping that every operation shares: the copy, the guards, `set`, `keep` and `accept`. */
export abstract class ExpenseSessionCore {
  protected current: ExpenseSessionState = {
    days: [],
    commands: [],
    conflicts: [],
    ready: false,
    initialized: false,
    message: "",
    pending: false,
    cached: false,
    viewBehind: false,
  };
  protected readonly listeners = new Set<() => void>();
  protected workbookId: string | null = null;
  protected pendingCommand: ExpenseCommand | null = null;
  protected pendingRestore: string | null = null;
  protected epoch = 0;
  protected busy = false;
  protected sequence = 0;
  protected refreshing: Promise<void> | null = null;
  /** The access and workbook of the newest save whose readable tab was not written yet. */
  private viewAsked: { readonly token: string; readonly workbookId: string } | null = null;
  private readonly ownTurns = new ViewTurns();
  constructor(
    protected readonly deps: {
      readonly rest: RestClient;
      readonly cache?: ExpenseCache;
      readonly newId: () => string;
      readonly access: (purpose: "read" | "write" | "background") => Promise<Access>;
      readonly workbookId?: string | null;
      readonly today?: () => IsoDate;
      /** Runs one writer of the readable tab at a time. The app shares its turns with workbook organization. */
      readonly viewTurn?: (work: () => Promise<void>) => Promise<void>;
      /** What became of a refresh of the connected workbook: every failure, and a success when no newer one waits. */
      readonly onViewResult?: (updated: boolean) => void;
    },
  ) {
    const copy = deps.cache?.load();
    if (copy !== null && copy !== undefined && (deps.workbookId === undefined || deps.workbookId === copy.workbookId)) {
      const history = parseExpenseHistory(copy.commands);
      if (history !== null) {
        this.workbookId = copy.workbookId;
        this.pendingCommand = copy.pending;
        this.pendingRestore = copy.pendingRestore ?? null;
        const pending = this.pendingCommand !== null || this.pendingRestore !== null;
        this.current = {
          ...history,
          initialized: copy.initialized,
          ready: true,
          cached: true,
          viewBehind: false,
          pending,
          message: pending
            ? "A previous save needs checking. Its outcome will be reconciled before another write."
            : "",
        };
      }
    }
  }
  get state(): ExpenseSessionState {
    return this.current;
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  protected set(next: ExpenseSessionState): void {
    this.current = next;
    for (const listener of this.listeners) listener();
  }
  protected keep(): void {
    if (this.workbookId !== null)
      this.deps.cache?.save({
        workbookId: this.workbookId,
        commands: this.current.commands,
        initialized: this.current.initialized,
        pending: this.pendingCommand,
        pendingRestore: this.pendingRestore,
      });
  }
  forget(): void {
    this.epoch++;
    this.workbookId = null;
    this.pendingCommand = null;
    this.pendingRestore = null;
    this.refreshing = null;
    this.viewAsked = null;
    this.deps.cache?.clear();
    this.set({
      days: [],
      commands: [],
      conflicts: [],
      ready: false,
      initialized: false,
      message: "",
      pending: false,
      cached: false,
      viewBehind: false,
    });
  }
  /**
   * The spreadsheet was replaced by a restored one. Its own history is read from there, and only a save or recovery
   * nobody has an answer for yet comes along, so it can still be checked or given up.
   */
  moveTo(workbookId: string): void {
    const { pendingCommand, pendingRestore } = this;
    this.forget();
    this.workbookId = workbookId;
    this.pendingCommand = pendingCommand;
    this.pendingRestore = pendingRestore;
    if (pendingCommand === null && pendingRestore === null) return;
    this.set({ ...this.current, pending: true });
    this.keep();
  }
  /** Only the confirmed workbook-recovery journey may carry the device history to a replacement. */
  prepareWorkbookRecovery(workbookId: string): boolean {
    if (this.busy || this.pendingCommand !== null || this.pendingRestore !== null) return false;
    this.sequence++;
    this.refreshing = null;
    this.workbookId = workbookId;
    this.viewAsked = null;
    this.set({
      ...this.current,
      ready: false,
      cached: true,
      viewBehind: false,
      message:
        "Your expense copy is preserved. Restore it into the replacement workbook before recording new expenses.",
    });
    this.keep();
    return true;
  }
  protected containsKnownHistory(commands: readonly ExpenseCommand[]): boolean {
    return holdsEveryCommand(commands, this.current.commands);
  }
  protected accept(result: ExpenseSaveOutcome): ExpenseSaveOutcome {
    if (result.status === "saved" || result.status === "conflict") {
      const history = "commands" in result ? parseExpenseHistory(result.commands) : null;
      if (history === null || !this.containsKnownHistory(history.commands)) {
        const message =
          "The returned expense history does not include every known saved correction. Your device copy and original request were preserved. Check the workbook before another write.";
        this.set({
          ...this.current,
          ready: false,
          pending: this.pendingCommand !== null || this.pendingRestore !== null,
          message,
        });
        this.keep();
        return { status: "unknown", message };
      }
    }
    if (result.status !== "unknown") this.pendingCommand = null;
    if (result.status === "saved" || result.status === "conflict") {
      const history = "commands" in result ? parseExpenseHistory(result.commands) : null;
      this.set({
        ...this.current,
        ...(history ?? { days: result.days }),
        initialized: true,
        ready: true,
        cached: false,
        pending: false,
        message: result.status === "conflict" ? result.message : "",
      });
    } else this.set({ ...this.current, pending: this.pendingCommand !== null, message: result.message });
    this.keep();
    return result;
  }
  /**
   * Brings the readable tab up to the checked records, after a save was confirmed and never in its way. One at a time:
   * while one runs, the newest request waits and stands for every earlier one.
   */
  protected refreshView(access: { readonly token: string; readonly workbook: Workbook }): void {
    this.viewAsked = { token: access.token, workbookId: access.workbook.id };
    const write = (): Promise<void> => this.writeView();
    void (this.deps.viewTurn?.(write) ?? this.ownTurns.run(write));
  }
  /**
   * Writes what is checked now, not what was saved when it was asked for, so it is never older than an earlier write.
   * It never rejects, and it stops before its write when the account, the device or the workbook has changed.
   */
  private async writeView(): Promise<void> {
    const asked = this.viewAsked;
    this.viewAsked = null;
    if (asked === null) return;
    const epoch = this.epoch;
    const alive = (): boolean => epoch === this.epoch && this.workbookId === asked.workbookId;
    const newest = (): boolean => this.viewAsked === null;
    let updated = false;
    try {
      // Records that failed their last check are not shown as current; organization rebuilds the tab from checked ones.
      const { days, conflicts, ready } = this.current;
      updated =
        alive() &&
        ready &&
        (await refreshExpenseView(
          this.deps.rest,
          asked.token,
          asked.workbookId,
          days,
          conflicts,
          this.deps.today?.(),
          alive,
        ));
    } catch {
      // The records are saved whatever became of their readable copy.
    }
    // Nothing is said about a workbook that is no longer connected.
    if (!alive()) return;
    // A newer request speaks for both to the person. A write without an answer may still land after it, though, so a
    // failure is always reported: the next refresh that succeeds then has the workbook organized once more.
    if (newest()) this.setViewBehind(!updated);
    else if (updated) return;
    this.deps.onViewResult?.(updated);
  }
  private setViewBehind(viewBehind: boolean): void {
    if (this.current.viewBehind !== viewBehind) this.set({ ...this.current, viewBehind });
  }
  /**
   * Organization wrote the readable tab from these records. When they hold everything known here, a refresh still
   * waiting could only write the same or less, so it is dropped.
   */
  viewRebuilt(commands: readonly ExpenseCommand[]): void {
    if (!holdsEveryCommand(commands, this.current.commands)) return;
    this.viewAsked = null;
    this.setViewBehind(false);
  }
  exportBackup(): string {
    return encodeExpenseBackup(this.current.commands);
  }
  previewBackup(text: string): ExpenseHistory | null {
    try {
      return decodeExpenseBackup(JSON.parse(text) as unknown);
    } catch {
      return null;
    }
  }
}
