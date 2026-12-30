import type {
  ConnectOutcome,
  RestoreOutcome,
  SessionState,
  TidyOutcome,
  UseSheetOutcome,
  VerifyOutcome,
  Workbook,
} from "../../../../applications/session/session-model";
import type { AddKeyOutcome, FolderOutcome } from "../../../../applications/session/session-model";
import type {
  BackupOutcome,
  BackupSettings,
  RestoreBackupOutcome,
} from "../../../../applications/session/backup-model";
import { signInFailed } from "../../presentation/google-text";
import type { ImportDrafts, KeptDrafts, TypedStatementDrafts } from "../../../../applications/import/import-draft";
import type { RemoteSave } from "../../../../applications/import/import-model";
import type { ExpenseSaveOutcome } from "../../../../applications/session/expense-model";
import { FRESH_RENEWAL } from "../../../../applications/session/renewal-policy";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
import { ExpenseSession } from "./expense-session";
import { CheckpointSession } from "./checkpoint-session";
import { type CheckpointStore, createCheckpointStore } from "../../../../adapters/browser/storage/checkpoint-store";
import type { KeyValueStore } from "../../../../adapters/browser/storage/ledger-cache";
import { NEEDS, type SessionDeps, WRITE_MINIMUM_MILLISECONDS } from "./stack/session-policy";
import { SessionCore, initialState } from "./stack/session-core";
import { SessionAccess } from "./stack/session-access";
import { SessionTidy } from "./stack/session-tidy";
import { SessionFolder } from "./stack/session-folder";
import { SessionArchive } from "./stack/session-archive";
import { SessionBankTabs } from "./stack/session-bank-tabs";
import { SessionBackups } from "./stack/session-backups";
import { SessionPrices } from "./stack/session-prices";
import { SessionSheets } from "./stack/session-sheets";
import { SessionSync } from "./stack/session-sync";
import { SessionRecords } from "./stack/session-records";
import { SessionRestore } from "./stack/session-restore";
import { deviceToday } from "./local-date";
import { readAgain } from "./review-sheet";

/** A throwaway store for a session built without one (tests, previews): nothing survives it. */
function memoryCheckpointStore(): CheckpointStore {
  const data = new Map<string, string>();
  const held: KeyValueStore = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
  return createCheckpointStore(() => held, "memory.");
}

/**
 * One person's data on one device: the Google spreadsheet (the record), the saved
 * copy (an accelerator), and the sign-in that connects them. It holds no figure
 * of its own. Short-lived access is kept on the device and renewed quietly on the
 * person's next click, naming the remembered account, so the connection outlasts
 * Google's one-hour token without asking them to sign in again.
 *
 * It is built from parts that each own their fields, all handed the one shared core: access to Google, the readable
 * views, reading the spreadsheet and the save port. This class wires them, forgets the device and says why a feature
 * is blocked; every other public method passes straight to the part that does the work.
 */
export class Session {
  readonly expenses: ExpenseSession;
  readonly checkpoints: CheckpointSession;
  /** The save port the import screens use. It saves to the spreadsheet and reads the result back. */
  readonly save: RemoteSave;
  /** The unfinished import on this device. A screen that outlives its spreadsheet can no longer write to it. */
  readonly importDrafts: ImportDrafts;
  /** The statement being typed on this device, under the same rule. */
  readonly typedDrafts: TypedStatementDrafts;
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly tidy: SessionTidy;
  private readonly folder: SessionFolder;
  private readonly archive: SessionArchive;
  private readonly bankTabs: SessionBankTabs;
  private readonly backups: SessionBackups;
  private readonly prices: SessionPrices;
  private readonly sheets: SessionSheets;
  private readonly sync: SessionSync;
  private readonly restore: SessionRestore;

  constructor(deps: SessionDeps) {
    // Each callback reaches a part built just below; none runs before the constructor has finished.
    this.core = new SessionCore(deps, initialState(deps), (authorization) => {
      this.access.unauthorized(authorization);
    });
    this.access = new SessionAccess(this.core, () => this.sync.refreshIfNeeded());
    this.folder = new SessionFolder(this.core, this.access);
    this.archive = new SessionArchive(this.core, this.access, this.folder);
    this.tidy = new SessionTidy(this.core, this.access, this.archive, this);
    this.bankTabs = new SessionBankTabs(this.core, this.access, this.tidy, this.archive);
    this.backups = new SessionBackups(this.core, this.access, this.folder, this);
    this.prices = new SessionPrices(this.core, this.access, this.folder);
    this.sheets = new SessionSheets(this.core, this.access, this);
    const { archive, backups, prices, sheets } = this;
    this.sync = new SessionSync(
      this.core,
      this.access,
      this.tidy,
      this.folder,
      { archive, backups, prices, sheets },
      this,
    );
    this.save = new SessionRecords(this.core, this.access, this.sync, this.backups).save;
    const bound = <Draft>(drafts: KeptDrafts<Draft> | undefined): KeptDrafts<Draft> => ({
      load: (workbookId) => drafts?.load(workbookId) ?? null,
      save: (workbookId, draft) =>
        workbookId === this.core.current.workbook?.id && (drafts?.save(workbookId, draft) ?? false),
      clear: () => drafts?.clear(),
    });
    const lists = bound(deps.importDrafts);
    this.importDrafts = { ...lists, load: (workbookId) => readAgain(lists.load(workbookId)) };
    this.typedDrafts = bound(deps.typedDrafts);
    this.restore = new SessionRestore(this.core, this.access, this.sync, this.backups, this);
    this.access.hint = deps.accountHint?.load(deps.clientId) ?? null;
    const { workbook } = this.core.current;
    if (workbook !== null) {
      this.access.token = deps.googleSession?.load(deps.clientId, workbook.id, deps.now()) ?? null;
      // Remembered, but not yet confirmed this visit: the next click renews access if it is missing.
      if (this.access.token === null) this.core.current = { ...this.core.current, connection: "waiting" };
    }
    this.expenses = new ExpenseSession({
      rest: this.core.deps.rest,
      newId: deps.newId,
      workbookId: this.core.current.workbook?.id ?? null,
      viewTurn: (work) => {
        const turn = this.tidy.viewTurns.run(work);
        this.core.later(turn);
        return turn;
      },
      onViewResult: (updated) => {
        if (!updated) {
          this.tidy.organizationPending = true;
          this.core.set({
            ...this.core.current,
            organization: {
              status: "pending",
              message:
                "Your expense entry is saved. Its readable page in your sheet will be refreshed on the next connection or save.",
            },
          });
        } else if (this.tidy.organizationPending && this.core.current.workbook !== null)
          this.tidy.queueViews(this.core.current.workbook, this.core.current.ledger, [], true);
      },
      today: () => deviceToday(deps.now()),
      ...(deps.expenseCache === undefined ? {} : { cache: deps.expenseCache }),
      access: (purpose) => this.featureAccess(purpose, (blocked) => this.expenseBlockedMessage(blocked)),
    });
    this.checkpoints = new CheckpointSession({
      rest: this.core.deps.rest,
      store: deps.checkpointStore ?? memoryCheckpointStore(),
      lock: deps.checkpointLock ?? { run: () => Promise.resolve({ status: "unsupported" as const }) },
      newId: deps.newId,
      workbookId: this.core.current.workbook?.id ?? null,
      today: () => deviceToday(deps.now()),
      access: (purpose) => this.featureAccess(purpose, (blocked) => this.checkpointBlockedMessage(blocked)),
    });
  }

  get state(): SessionState {
    return this.core.state;
  }

  subscribe(listener: () => void): () => void {
    return this.core.subscribe(listener);
  }

  /** Signs in, finds or creates the spreadsheet, and loads the ledger. This is the whole of getting started. */
  connect(): Promise<ConnectOutcome> {
    return this.sync.connect();
  }

  /** Confirms the saved copy against the spreadsheet. A failed or odd answer never replaces the copy. */
  refresh(): Promise<ConnectOutcome> {
    this.sheets.lookAgain();
    return this.sync.refresh();
  }

  /** A bounded read using existing access. Background work never opens OAuth or creates a workbook. */
  refreshIfNeeded(): Promise<void> {
    return this.sync.refreshIfNeeded();
  }

  /** Re-creates the spreadsheet, or refills an empty one, from this device's copy, after the person confirms. */
  restoreFromDevice(): Promise<RestoreOutcome> {
    return this.restore.restoreFromDevice();
  }

  /** Proves the saved ledger can be rebuilt from its stored bank statements. It reads only. */
  verifyHistory(): Promise<VerifyOutcome> {
    return this.sync.verifyHistory();
  }

  /**
   * Checks both record stores, rebuilds their readable views, puts the sheet in its folder, completes the archive and keeps
   * a backup. With the person's tick, the bank tabs whose pages are in the archive then go from the sheet.
   */
  async tidySheet(options: { readonly removeBankTabs?: boolean } = {}): Promise<TidyOutcome> {
    const { workbook } = this.core.current;
    const { generation } = this.core;
    const outcome = await this.tidy.tidySheet(options.removeBankTabs);
    if (outcome.status !== "tidied" || workbook === null) return outcome;
    const folder = await this.folder.placeOrganized(workbook, generation);
    const archive = await this.archive.build(workbook, generation);
    const backup = await this.backups.now(workbook, generation);
    const bankTabs =
      options.removeBankTabs === true
        ? await this.bankTabs.remove(workbook, generation, { archive, backup })
        : undefined;
    return {
      ...outcome,
      folder,
      ...(archive.status === "superseded" ? {} : { archive }),
      ...(backup.status === "superseded" ? {} : { backup }),
      ...(bankTabs === undefined || bankTabs.status === "superseded" ? {} : { bankTabs }),
    };
  }

  /** Looks what backups there are, with access it already has. It reads only. */
  checkBackups(): Promise<void> {
    return this.backups.look();
  }

  /** Makes a backup now, unless the newest one already holds everything. */
  async backUp(): Promise<BackupOutcome> {
    const { workbook } = this.core.current;
    return workbook === null ? { status: "superseded" } : this.backups.now(workbook, this.core.generation);
  }

  /** Keeps how often a backup is made and how many stay. Says whether Google took it. */
  chooseBackups(settings: BackupSettings): Promise<boolean> {
    return this.backups.choose(settings);
  }

  /** Puts a backup in the place of the spreadsheet, after the person confirms. */
  restoreBackup(backupId: string): Promise<RestoreBackupOutcome> {
    return this.restore.restoreBackup(backupId);
  }

  /** Uses another portfolio spreadsheet of this account on this device, after the person confirms. It writes to neither. */
  useSheet(workbookId: string): Promise<UseSheetOutcome> {
    return this.sheets.use(workbookId, (workbook, token, generation) =>
      this.sync.load(workbook, token, false, generation, "chosen"),
    );
  }

  /** Collects the published prices that are missing, with access it already has. */
  checkPrices(): Promise<void> {
    return this.prices.look();
  }

  /** Keeps the person's key for the price service and tries it at once. */
  addPriceKey(key: string): Promise<AddKeyOutcome> {
    return this.prices.addKey(key);
  }

  /** Takes that key away. The prices stay. Says whether Google took it. */
  removePriceKey(): Promise<boolean> {
    return this.prices.removeKey();
  }

  /** Looks, with access it already has, whether the spreadsheet is in the FolioDash folder. It reads only. */
  checkFolder(): Promise<void> {
    return this.folder.check();
  }

  /** Moves the spreadsheet into the FolioDash folder, making the folder if there is none. `chosen` settles several. */
  async placeInFolder(chosen?: string): Promise<FolderOutcome> {
    const { workbook } = this.core.current;
    const { generation } = this.core;
    const outcome = await this.folder.place(chosen);
    if (outcome.status === "placed" && workbook !== null) {
      this.archive.folderChosen(workbook, generation);
      this.core.later(this.backups.now(workbook, generation));
    }
    return outcome;
  }

  /** Resolves when the readable tabs and pages written after a save have finished. They never delay or affect a save. */
  async idle(): Promise<void> {
    await this.tidy.idle();
    await this.archive.idle();
    await this.backups.idle();
    await this.prices.idle();
    await this.sheets.idle();
  }

  /** Whether the next click should renew Google access quietly: a remembered connection with little or no access left. */
  needsRenewal(): boolean {
    return this.access.needsRenewal();
  }

  /** Renews Google access on a click the person made for another reason. Call it synchronously from inside the click. */
  renewFromGesture(options: { readonly sync: boolean }): Promise<boolean> {
    return this.access.renewFromGesture(options);
  }

  /** The network is back: a failure that was only the network is forgiven. */
  resumeRenewal(): void {
    this.access.resumeRenewal();
  }

  /** Takes up Google access another window of this browser stored, if it is newer than this window's. */
  adoptStoredAccess(): boolean {
    return this.access.adoptStoredAccess();
  }

  /**
   * Saves a day from the person's press of Save. A connection reopened from this device's copy is checked first, in the
   * same press, because an open draft pauses every other check: without this, Save could never become possible. Call it
   * synchronously from the click, so Google's window may open. `expenses.save` still refuses an unchecked workbook.
   */
  async saveExpense(request: Parameters<ExpenseSession["save"]>[0], checking = false): Promise<ExpenseSaveOutcome> {
    if (this.core.current.workbook !== null && this.core.current.sheet === "unchecked") {
      const checked = await this.sync.refresh();
      // This press may be the check of an earlier save, which stays unresolved until Google has answered.
      const status = this.expenses.state.pending ? "unknown" : "not-saved";
      if (checked.status === "sign-in-failed")
        return { status, message: signInFailed(checked.reason, "Nothing was sent.") };
      if (checked.status === "call-failed")
        return {
          status,
          message: "Google could not be reached, so nothing was sent. Your amounts are still here; try Save again.",
        };
    }
    return this.expenses.save(request, checking);
  }

  /**
   * The signed-in access a feature needs, in the same terms for every feature. The tab can be opened before the
   * portfolio was checked on this visit, so a read checks the workbook itself; a write still needs a check that has succeeded.
   */
  private async featureAccess(
    purpose: "read" | "write" | "background",
    blocked: (purpose: "read" | "write") => string,
  ): Promise<
    | { readonly ok: true; readonly token: string; readonly workbook: Workbook }
    | { readonly ok: false; readonly message: string }
  > {
    if (this.core.current.workbook === null)
      return { ok: false, message: "Continue with Google first to create or find your private FolioDash workbook." };
    if (purpose === "background") {
      const token = this.access.validToken();
      return this.core.current.sheet === "ok" && token !== null
        ? { ok: true, token, workbook: this.core.current.workbook }
        : { ok: false, message: blocked("read") };
    }
    if (this.core.current.sheet !== "ok" && purpose === "read") {
      const outcome = await this.sync.refresh();
      if (outcome.status === "sign-in-failed")
        return { ok: false, message: signInFailed(outcome.reason, "Nothing was changed.") };
    }
    if (this.core.current.sheet !== "ok") return { ok: false, message: blocked(purpose) };
    const signed = await this.access.accessToken(purpose === "write" ? WRITE_MINIMUM_MILLISECONDS : 0);
    return signed.ok
      ? { ok: true, token: signed.token, workbook: this.core.current.workbook }
      : // A write here may be the check of an unresolved save, so say only that nothing new was sent.
        {
          ok: false,
          message: signInFailed(signed.reason, purpose === "write" ? "Nothing was sent." : "Nothing was changed."),
        };
  }

  /** Why checkpoints cannot be read or changed now. */
  private checkpointBlockedMessage(purpose: "read" | "write"): string {
    const { sheet } = this.core.current;
    if (sheet !== "ok" && sheet !== "unchecked") return NEEDS[sheet];
    if (purpose === "read")
      return "Google could not check your workbook, so your saved checkpoint copy was kept. Check again shortly.";
    return "Sync and check your Google Sheet in Your data before saving a checkpoint.";
  }

  /** Why expenses cannot be read or changed now, in the same words the portfolio uses for its sheet. */
  private expenseBlockedMessage(purpose: "read" | "write"): string {
    const { sheet } = this.core.current;
    if (sheet !== "ok" && sheet !== "unchecked") return NEEDS[sheet];
    if (purpose === "read")
      return "Google could not check your workbook, so your saved expense copy was kept. Check again shortly.";
    return "Sync and check your Google Sheet in Your data before changing expenses.";
  }

  /**
   * Reconnection renews the current workbook. An explicit account switch first drops the old
   * device context and discovers the selected account’s workbook through a new connection.
   */
  reconnect(options?: { readonly differentAccount?: boolean }): Promise<ConnectOutcome> {
    if (options?.differentAccount === true) {
      // A chooser is a new account connection, never a renewal of the previous workbook.
      // Hide and invalidate the former account before OAuth; cancellation must not expose it.
      this.forgetDevice(true, false);
      this.access.chooserOnNextSignIn = true;
      return this.sync.connect();
    }
    this.tidy.organizationChecked = null;
    this.access.token = null;
    this.core.deps.googleSession?.clear();
    this.access.chooserOnNextSignIn = false;
    this.sync.syncSequence++;
    this.core.set({ ...this.core.current, connection: "renewing" });
    return this.sync.refresh();
  }

  /** Wipes everything this device holds and signs out. The spreadsheet in Google is not touched. */
  forget(): void {
    this.forgetDevice(true);
  }

  /** Another window of this browser forgot the device: this one drops its copy too, and must not write anything back. */
  forgetFromElsewhere(): void {
    this.forgetDevice(false);
  }

  private forgetDevice(announce: boolean, revoke = true): void {
    this.core.generation++;
    this.sync.syncSequence++;
    this.access.lastAutoCheck = -Infinity;
    this.sync.freshness = null;
    this.sync.verifying = null;
    this.core.deps.googleSession?.clear();
    this.core.deps.accountHint?.clear();
    this.access.hint = null;
    this.access.renewal = FRESH_RENEWAL;
    this.access.chooserOnNextSignIn = false;
    if (announce) this.core.deps.coordination?.announceForgotten();
    this.access.signingIn = null;
    this.access.connecting = null;
    this.expenses.forget();
    this.checkpoints.forget();
    this.core.deps.cache.clear();
    this.core.deps.importDrafts?.clear();
    this.core.deps.typedDrafts?.clear();
    if (this.access.token !== null && announce && revoke) this.core.deps.revoke?.(this.access.token.accessToken);
    this.access.token = null;
    if (this.tidy.quietTimer !== null) clearTimeout(this.tidy.quietTimer);
    this.tidy.quietTimer = null;
    this.tidy.pendingView = null;
    this.tidy.pendingTabs = new Map();
    this.tidy.tidied = null;
    this.tidy.organizationPending = false;
    this.tidy.organizationChecked = null;
    this.tidy.organizationCheck = null;
    this.tidy.organizing = null;
    this.folder.forget();
    this.archive.forget();
    this.backups.forget();
    this.prices.forget();
    this.sheets.forget();
    this.core.set({
      mode: "signed-out",
      ledger: EMPTY_LEDGER,
      workbook: null,
      syncedAt: null,
      sheet: "unchecked",
      trailingRows: 0,
    });
  }
}
