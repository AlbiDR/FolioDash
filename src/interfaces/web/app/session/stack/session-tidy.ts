import type { TidyOutcome, Workbook } from "../../../../../applications/session/session-model";
import { readAllDirect, statementTab } from "../../../../../adapters/google/direct-ledger";
import { needsOrganization, writeGridTabs } from "../../../../../adapters/google/google-workbook";
import { EXPENSE_VIEW_TITLE, expenseView, readExpenses } from "../../../../../adapters/google/direct-expenses";
import { previousReadableViews, readableView } from "../../../../../applications/ledger/readable-view";
import { VIEW_TAB } from "../../../../../adapters/google/sheets-layout";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { type RawSheet, parseStoredSheet } from "../../../../../core/statements/raw-sheet";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { NEEDS, ORGANIZATION_CONFIRM_DELAYS } from "./session-policy";
import type { SessionAccess } from "./session-access";
import type { SessionCore, SessionFeatures } from "./session-core";
import { holdsEveryCommand } from "../../../../../core/integrity/known-commands";
import { browserLocalDate } from "../local-date";
import { ViewTurns } from "./view-turns";

const ACCOUNT_CHANGED: TidyOutcome = {
  status: "failed",
  message: "The connected account changed before organization. No layout batch was submitted.",
};

/** The readable spreadsheet views and their organization: queued after a quiet moment, written once, tidied on request. */
export class SessionTidy {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly features: SessionFeatures;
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

  constructor(core: SessionCore, access: SessionAccess, features: SessionFeatures) {
    this.core = core;
    this.access = access;
    this.features = features;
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
      if (generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id) return;
      if (!needed.ok) {
        this.core.set({
          ...this.core.current,
          organization: {
            status: "pending",
            message:
              "Spreadsheet organization could not be checked. It will be checked again when Google is available.",
          },
        });
        return;
      }
      this.organizationChecked = workbook.id;
      if (needed.tabCount !== undefined) this.core.set({ ...this.core.current, workbookTabs: needed.tabCount });
      if (needed.value) {
        this.core.set({
          ...this.core.current,
          organization: {
            status: "pending",
            message: "Your spreadsheet views need rebuilding. Organization will run after activity settles.",
          },
        });
        this.queueViews(workbook, state, [], true);
      } else
        this.core.set({
          ...this.core.current,
          organization: {
            status: "current",
            message: "The spreadsheet uses the current layout. Saved views are maintained automatically.",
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
          ...tabs.map((tab) => statementTab(tab, this.core.deps.present)),
        ]);
    if (generation !== this.core.generation || this.core.current.workbook?.id !== view.workbook.id) return;
    const success = "status" in result ? result.status === "tidied" : result.ok;
    if (success) {
      if (!full)
        this.core.set({
          ...this.core.current,
          organization: {
            status: "preservedTabs" in result && result.preservedTabs ? "needs-attention" : "current",
            message:
              "preservedTabs" in result && result.preservedTabs
                ? "Saved views were refreshed. Unrecognized duplicate candidates were preserved for review."
                : "Saved spreadsheet views were refreshed and organized.",
          },
        });
    } else {
      if (!this.hasPendingView()) this.pendingView = view;
      for (const tab of tabs) if (!this.pendingTabs.has(tab.date)) this.pendingTabs.set(tab.date, tab.sheet);
      const message =
        "message" in result && typeof result.message === "string"
          ? result.message
          : "The readable spreadsheet views could not be refreshed. Saved records are preserved; maintenance will retry on a later connection or save.";
      this.core.set({ ...this.core.current, organization: { status: "needs-attention", message } });
    }
  }

  /**
   * Checks both record stores, then rebuilds and organizes their readable views in
   * one atomic batch. Record values and concurrent-write markers are never changed.
   */
  async tidySheet(): Promise<TidyOutcome> {
    const { workbook } = this.core.current;
    if (workbook === null) return { status: "failed", message: "There is no Google Sheet to tidy yet." };
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (this.flushing !== null) await this.flushing;
    const pending = this.pendingView;
    const outcome = await this.organizeWorkbook(workbook, signed.token);
    if (outcome.status === "tidied" && this.pendingView === pending) {
      this.pendingView = null;
      this.pendingTabs = new Map();
      if (this.quietTimer !== null) clearTimeout(this.quietTimer);
      this.quietTimer = null;
    }
    return outcome;
  }

  private organizeWorkbook(workbook: Workbook, token: string): Promise<TidyOutcome> {
    if (this.organizing !== null) return this.organizing;
    const generation = this.core.generation;
    // It reads the expense records inside its turn, so no refresh that began from older ones can land after it.
    const turn = this.viewTurns.run(() => this.performOrganization(workbook, token, generation));
    const work = turn.then((outcome) => {
      if (generation === this.core.generation && outcome.status !== "tidied") {
        this.organizationPending = true;
        this.core.set({
          ...this.core.current,
          organization: {
            status: "needs-attention",
            message: "message" in outcome ? outcome.message : "Spreadsheet organization needs a Google connection.",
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
  private async performOrganization(workbook: Workbook, token: string, generation: number): Promise<TidyOutcome> {
    const changed = (): boolean =>
      generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id;
    if (changed()) return ACCOUNT_CHANGED;
    const localRevision = this.core.current.ledger.revision;
    this.core.set({
      ...this.core.current,
      organization: { status: "organizing", message: "Organizing your spreadsheet from checked records…" },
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
      return { status: "needs-attention", message: `${expenses.message} Organization was not started.` };
    if (expenses.status === "ok" && !holdsEveryCommand(expenses.commands, this.features.expenses.state.commands))
      return {
        status: "needs-attention",
        message:
          "Google is missing expense corrections known on this device. Organization was not started; preserve the device copy and review the workbook.",
      };
    const today = browserLocalDate(this.core.deps.now());
    if (today === null)
      return {
        status: "failed",
        message: "The device date is outside the supported range. Organization was not started.",
      };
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
        ...months.map((month) => statementTab(month, this.core.deps.present)),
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
          "Organization could not be confirmed. Google may have applied the layout if its response was lost. If a tab has an unrecognized or duplicate ownership marker, or an unmarked tab differs from the saved view, it is preserved and organization stops. Check your connection and workbook before trying again. Saved financial records are never rewritten by this action.",
      };
    if (generation === this.core.generation) {
      if (expenses.status === "ok") this.features.expenses.viewRebuilt(expenses.commands);
      this.organizationPending = false;
      this.organizationChecked = workbook.id;
      this.core.set({
        ...this.core.current,
        organization: {
          status: written.preservedTabs ? "needs-attention" : "current",
          message: written.preservedTabs
            ? `${String(written.preservedTabs)} unrecognized duplicate candidate(s) were preserved for review. Verified generated views were organized.`
            : `Spreadsheet organized. ${String(written.consolidatedTabs ?? 0)} verified duplicate tab(s) consolidated.`,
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
            "A save completed during organization. The newest readable views will be refreshed after activity settles.",
        },
      });
      this.queueViews(workbook, this.core.current.ledger, [], true);
    }
    return {
      status: "tidied",
      months: months.length,
      withoutStatement: all.state.snapshots.length - months.length,
      ...(written.consolidatedTabs ? { consolidatedTabs: written.consolidatedTabs } : {}),
      ...(written.preservedTabs ? { preservedTabs: written.preservedTabs } : {}),
    };
  }
}
