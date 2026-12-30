import type { TidyOutcome, Workbook } from "../../../../../applications/session/session-model";
import { readAllDirect, statementTab } from "../../../../../adapters/google/direct-ledger";
import { type GridTab, needsOrganization, writeGridTabs } from "../../../../../adapters/google/google-workbook";
import { EXPENSE_VIEW_TITLE, expenseView, readExpenses } from "../../../../../adapters/google/direct-expenses";
import { previousReadableViews, readableView } from "../../../../../applications/ledger/readable-view";
import { besideBankTabs } from "../../../../../adapters/google/workbook/tabs";
import { VIEW_TAB } from "../../../../../adapters/google/sheets-layout";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { type RawSheet, parseStoredSheet } from "../../../../../core/statements/raw-sheet";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { countOf } from "../../../presentation/count-text";
import { NEEDS, ORGANIZATION_CONFIRM_DELAYS } from "./session-policy";
import type { SessionAccess } from "./session-access";
import type { SessionArchive } from "./session-archive";
import type { SessionCore, SessionFeatures } from "./session-core";
import { holdsEveryCommand } from "../../../../../core/integrity/known-commands";
import { browserLocalDate } from "../local-date";
import { ViewTurns } from "./view-turns";

const ACCOUNT_CHANGED: TidyOutcome = {
  status: "failed",
  message: "The Google account changed before your data was organized. Nothing was changed.",
};

/** The readable spreadsheet views and their organization: queued after a quiet moment, written once, tidied on request. */
export class SessionTidy {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly features: SessionFeatures;
  private readonly archive: SessionArchive;
  pendingTabs = new Map<IsoDate, RawSheet>();
  pendingView: { readonly workbook: Workbook; readonly state: LedgerState } | null = null;
  quietTimer: ReturnType<typeof setTimeout> | null = null;
  tidied: string | null = null;
  organizationChecked: string | null = null;
  organizationCheck: Promise<void> | null = null;
  organizationPending = false;
  flushing: Promise<void> | null = null;
  organizing: Promise<TidyOutcome> | null = null;
  /** Shared with the refresh after an expense save, because organization writes the readable expense tab too. */
  readonly viewTurns = new ViewTurns();

  constructor(core: SessionCore, access: SessionAccess, archive: SessionArchive, features: SessionFeatures) {
    this.core = core;
    this.access = access;
    this.features = features;
    this.archive = archive;
  }

  /**
   * The bank tabs of these statements. Once there is an archive the spreadsheet gets no new one, and only a tab it still has
   * is kept true to its statement. Without an answer about the archive none is added either: it would have to go again.
   */
  private async bankTabs(
    workbook: Workbook,
    token: string,
    months: readonly { readonly date: IsoDate; readonly sheet: RawSheet }[],
  ): Promise<readonly GridTab[]> {
    if (months.length === 0) return [];
    const addWhen = (await this.archive.exists(workbook, token)) === false ? besideBankTabs : () => false;
    return months.map((month) => ({ ...statementTab(month, this.core.deps.present), addWhen }));
  }

  private countBankTabs(count: number | undefined): void {
    if (count !== undefined) this.core.set({ ...this.core.current, bankTabs: count });
  }

  /** Resolves when the readable tabs written after a save have finished. They never delay a save and never affect it. */
  async idle(): Promise<void> {
    while (this.core.background.size > 0) await Promise.allSettled([...this.core.background]);
    if (this.quietTimer !== null) {
      clearTimeout(this.quietTimer);
      this.quietTimer = null;
    }
    await this.flushViews();
    while (this.core.background.size > 0) await Promise.allSettled([...this.core.background]);
  }

  private hasPendingView(): boolean {
    return this.pendingView !== null;
  }

  queueViews(
    workbook: Workbook,
    state: LedgerState,
    months: readonly { readonly date: IsoDate; readonly sheet: RawSheet }[],
    organize = false,
  ): void {
    this.organizationPending ||= organize;
    this.pendingView = { workbook, state };
    for (const month of months) this.pendingTabs.set(month.date, month.sheet);
    if (this.quietTimer !== null) clearTimeout(this.quietTimer);
    this.quietTimer = setTimeout(() => {
      this.quietTimer = null;
      this.core.later(this.flushViews());
    }, this.core.deps.quietMilliseconds ?? 1500);
  }

  async scheduleOrganization(
    workbook: Workbook,
    token: string,
    state: LedgerState,
    generation: number,
    expectedViews: readonly string[] = [],
  ): Promise<void> {
    if (this.organizationPending) {
      this.queueViews(workbook, state, [], true);
      return;
    }
    if (this.organizationChecked === workbook.id || this.organizationCheck !== null) return;
    const work = (async () => {
      const needed = await needsOrganization(this.core.deps.rest, token, workbook.id, expectedViews);
      const lacking = needed.ok && needed.incomplete === true && (await this.archive.exists(workbook, token)) === false;
      if (generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id) return;
      if (!needed.ok) {
        this.core.set({
          ...this.core.current,
          organization: {
            status: "pending",
            message: "FolioDash could not check whether your sheet is in order. It tries again when Google answers.",
          },
        });
        return;
      }
      this.organizationChecked = workbook.id;
      this.countBankTabs(needed.bankTabs);
      if (needed.value || lacking) {
        this.core.set({
          ...this.core.current,
          organization: {
            status: "pending",
            message: "Some pages of your sheet need a refresh. FolioDash does it by itself in a moment.",
          },
        });
        this.queueViews(workbook, state, [], true);
      } else
        this.core.set({
          ...this.core.current,
          organization: {
            status: "current",
            message: "Your sheet uses the current layout. Its pages are kept up to date by themselves.",
          },
        });
    })();
    this.organizationCheck = work;
    try {
      await work;
    } finally {
      if (this.organizationCheck === work) this.organizationCheck = null;
    }
  }

  /** Serialize maintenance and view writes; refused derived views wait for a later connection/save. */
  private flushViews(): Promise<void> {
    if (this.flushing !== null) return this.flushing;
    const work = this.writePendingViews();
    this.flushing = work;
    void work.finally(() => {
      if (this.flushing === work) this.flushing = null;
    });
    return work;
  }

  private async writePendingViews(): Promise<void> {
    const view = this.pendingView;
    const token = this.access.validToken();
    if (view === null || token === null || this.core.current.sheet !== "ok") return;
    const generation = this.core.generation;
    const tabs = [...this.pendingTabs.entries()].map(([date, sheet]) => ({ date, sheet }));
    const full = this.organizationPending;
    this.pendingView = null;
    this.pendingTabs = new Map();
    const result = full
      ? await this.organizeWorkbook(view.workbook, token)
      : await writeGridTabs(this.core.deps.rest, token, view.workbook.id, [
          { title: VIEW_TAB, grid: readableView(view.state), legacyGrids: () => previousReadableViews(view.state) },
          ...(await this.bankTabs(view.workbook, token, tabs)),
        ]);
    if (generation !== this.core.generation || this.core.current.workbook?.id !== view.workbook.id) return;
    const success = "status" in result ? result.status === "tidied" : result.ok;
    if (success) {
      if ("bankTabs" in result && typeof result.bankTabs === "number") this.countBankTabs(result.bankTabs);
      if (!full)
        this.core.set({
          ...this.core.current,
          organization: {
            status: "preservedTabs" in result && result.preservedTabs ? "needs-attention" : "current",
            message:
              "preservedTabs" in result && result.preservedTabs
                ? "The pages of your sheet were refreshed. Some tabs look like copies, so FolioDash left them alone. Have a look at them."
                : "The pages of your sheet were refreshed and organized.",
          },
        });
    } else {
      if (!this.hasPendingView()) this.pendingView = view;
      for (const tab of tabs) if (!this.pendingTabs.has(tab.date)) this.pendingTabs.set(tab.date, tab.sheet);
      const message =
        "message" in result && typeof result.message === "string"
          ? result.message
          : "The pages of your sheet could not be refreshed. Your records are safe. FolioDash tries again the next time you connect or save.";
      this.core.set({ ...this.core.current, organization: { status: "needs-attention", message } });
    }
  }

  /**
   * Checks both record stores, then rebuilds and organizes their readable views in
   * one atomic batch. Record values and concurrent-write markers are never changed.
   * `leaveBankTabs` leaves the bank tabs as they are, so a change somebody made to one is still seen before it is removed.
   */
  async tidySheet(leaveBankTabs = false): Promise<TidyOutcome> {
    const { workbook } = this.core.current;
    if (workbook === null) return { status: "failed", message: "There is no Google Sheet to tidy yet." };
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (this.flushing !== null) await this.flushing;
    const pending = this.pendingView;
    const outcome = await this.organizeWorkbook(workbook, signed.token, leaveBankTabs);
    if (outcome.status === "tidied" && this.pendingView === pending) {
      this.pendingView = null;
      this.pendingTabs = new Map();
      if (this.quietTimer !== null) clearTimeout(this.quietTimer);
      this.quietTimer = null;
    }
    return outcome;
  }

  private organizeWorkbook(workbook: Workbook, token: string, leaveBankTabs = false): Promise<TidyOutcome> {
    if (this.organizing !== null) return this.organizing;
    const generation = this.core.generation;
    // It reads the expense records inside its turn, so no refresh that began from older ones runs after it.
    const turn = this.viewTurns.run(() => this.performOrganization(workbook, token, generation, leaveBankTabs));
    const work = turn.then((outcome) => {
      if (generation === this.core.generation && outcome.status !== "tidied") {
        this.organizationPending = true;
        this.core.set({
          ...this.core.current,
          organization: {
            status: "needs-attention",
            message: "message" in outcome ? outcome.message : "Connect to Google to organize your data.",
          },
        });
      }
      return outcome;
    });
    this.organizing = work;
    void work.finally(() => {
      if (this.organizing === work) this.organizing = null;
    });
    return work;
  }

  /** `generation` is the one the action began in: the account can change while this waits for its turn. */
  private async performOrganization(
    workbook: Workbook,
    token: string,
    generation: number,
    leaveBankTabs: boolean,
  ): Promise<TidyOutcome> {
    const changed = (): boolean =>
      generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id;
    if (changed()) return ACCOUNT_CHANGED;
    const localRevision = this.core.current.ledger.revision;
    this.core.set({
      ...this.core.current,
      organization: { status: "organizing", message: "Organizing your data…" },
    });
    const all = await readAllDirect(this.core.deps.rest, token, workbook.id, true);
    if (all.status === "update-required") return { status: "needs-attention", message: all.message };
    if (all.status === "damaged") return { status: "needs-attention", message: `${all.message} Nothing was changed.` };
    if (all.status === "unavailable") {
      return all.failure === "missing" || all.failure === "not-a-ledger"
        ? { status: "needs-attention", message: NEEDS[all.failure === "missing" ? "missing" : "not-a-ledger"] }
        : { status: "failed", message: "Google could not be reached, so nothing was changed." };
    }
    const months = all.sources.flatMap((source) => {
      const sheet = parseStoredSheet(source.sheet);
      return sheet === null ? [] : [{ date: source.date, sheet }];
    });
    const expenses = await readExpenses(
      this.core.deps.rest,
      token,
      workbook.id,
      this.features.expenses.state.initialized,
    );
    if (expenses.status === "damaged" || expenses.status === "unavailable")
      return { status: "needs-attention", message: `${expenses.message} Nothing was organized.` };
    if (expenses.status === "ok" && !holdsEveryCommand(expenses.commands, this.features.expenses.state.commands))
      return {
        status: "needs-attention",
        message:
          "Your sheet lacks expense corrections that this device has. Nothing was organized. Keep the copy on this device and check your sheet.",
      };
    const today = browserLocalDate(this.core.deps.now());
    if (today === null)
      return {
        status: "failed",
        message: "The date on this device looks wrong. Nothing was organized.",
      };
    // Their pages are in the archive, so the bank tabs that are left are not rebuilt over whatever somebody did to them.
    const leave = leaveBankTabs || (await this.archive.exists(workbook, token)) !== false;
    const bankTabs = leave ? [] : await this.bankTabs(workbook, token, months);
    if (changed()) return ACCOUNT_CHANGED;
    const written = await writeGridTabs(
      this.core.deps.rest,
      token,
      workbook.id,
      [
        { title: VIEW_TAB, grid: readableView(all.state), legacyGrids: () => previousReadableViews(all.state) },
        ...(expenses.status === "ok"
          ? [{ title: EXPENSE_VIEW_TITLE, grid: expenseView(expenses.days, expenses.conflicts, today) }]
          : []),
        ...bankTabs,
      ],
      {
        completeOrganization: true,
        runId: this.core.deps.newId(),
        confirm: {
          delays: this.core.deps.organizationConfirmDelays ?? ORGANIZATION_CONFIRM_DELAYS,
          wait: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
        },
      },
    );
    if (!written.ok)
      return {
        status: "failed",
        message:
          written.message ??
          "Google did not confirm that your data was organized. It may have been done all the same. FolioDash stops at a tab that looks like a copy or was changed by hand, and leaves it alone. Check your connection and your sheet before you try again. Organizing never changes your saved records.",
      };
    if (generation === this.core.generation) {
      this.countBankTabs(written.bankTabs);
      if (expenses.status === "ok") this.features.expenses.viewRebuilt(expenses.commands);
      this.organizationPending = false;
      this.organizationChecked = workbook.id;
      this.core.set({
        ...this.core.current,
        organization: {
          status: written.preservedTabs ? "needs-attention" : "current",
          message: written.preservedTabs
            ? `Your data is organized. ${countOf(written.preservedTabs, "tab looks like a copy, so FolioDash left it alone. Have a look at it.", "tabs look like copies, so FolioDash left them alone. Have a look at them.")}`
            : "Your data is organized. The pages of your sheet are kept up to date by themselves.",
        },
      });
    }
    if (
      generation === this.core.generation &&
      (this.core.current.ledger.revision !== localRevision ||
        !holdsEveryCommand(expenses.status === "ok" ? expenses.commands : [], this.features.expenses.state.commands))
    ) {
      this.core.set({
        ...this.core.current,
        organization: {
          status: "pending",
          message:
            "Something was saved while your data was being organized. FolioDash refreshes the pages of your sheet in a moment.",
        },
      });
      this.queueViews(workbook, this.core.current.ledger, [], true);
    }
    return {
      status: "tidied",
      months: bankTabs.length - (written.skippedTabs ?? 0),
      withoutStatement: all.state.snapshots.length - months.length,
      ...(written.consolidatedTabs ? { consolidatedTabs: written.consolidatedTabs } : {}),
      ...(written.preservedTabs ? { preservedTabs: written.preservedTabs } : {}),
    };
  }
}
