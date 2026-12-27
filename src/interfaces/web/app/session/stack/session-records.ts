import type { Workbook } from "../../../../../applications/session/session-model";
import { signInFailed } from "../../../presentation/google-text";
import {
  type DirectDeps,
  attachDirect,
  backfillDirect,
  commitDirect,
  fenceRevisionDirect,
  outcomeDirect,
  readAllDirect,
  recoverRevisionDirect,
  reviseDirect,
} from "../../../../../adapters/google/direct-ledger";
import type { RemoteCommit } from "../../../../../adapters/google/ledger-results";
import type { AttachItem } from "../../../../../applications/ledger/ledger-service";
import type { BackfillStatement } from "../../../../../applications/import/backfill-review";
import type { FundCommand } from "../../../../../core/statements/import-plan";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { RawSheet } from "../../../../../core/statements/raw-sheet";
import type {
  CheckResult,
  StatementChange,
  RecordRequest,
  RecordResult,
  RemoteSave,
} from "../../../../../applications/import/import-model";
import { NOT_SENT_TEXT, NO_BACKUP_TEXT, WRITE_MINIMUM_MILLISECONDS } from "./session-policy";
import type { SessionAccess } from "./session-access";
import type { SessionCore } from "./session-core";
import type { SessionSync } from "./session-sync";
import type { SessionBackups } from "./session-backups";

type Mirror = { readonly date: IsoDate; readonly sheet: RawSheet };

const ACCOUNT_CHANGED_DURING_SAVE: RecordResult = {
  status: "unknown",
  message: "The account changed during this save. Check its outcome in the original workbook before another attempt.",
};

type Landed = Extract<RemoteCommit, { readonly status: "committed" | "already-committed" }>;

function landed(result: RemoteCommit): result is Landed {
  return result.status === "committed" || result.status === "already-committed";
}

/** What the import screens hear about a write Google did not commit. */
function notCommitted(
  result: Exclude<RemoteCommit, { readonly status: "committed" | "already-committed" | "stale" }>,
): RecordResult {
  switch (result.status) {
    case "rejected":
      return { status: "rejected", messages: result.messages };
    case "damaged":
      return { status: "damaged", message: result.message };
    case "not-sent":
      return { status: "not-saved", message: NOT_SENT_TEXT[result.failure] };
    case "not-committed":
    case "refused":
      return { status: "not-saved", message: result.message };
    case "unknown":
      return { status: "unknown", message: result.message };
  }
}

/** Saving to the spreadsheet: the save port the import screens use, with its receipts and read-back. */
export class SessionRecords {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly sync: SessionSync;
  private readonly backups: SessionBackups;
  /** The change that was held back because no backup could be made, and that the person was told goes ahead next time. */
  private toldWithout: string | null = null;
  /** The save port the import screens use. It saves to the spreadsheet and reads the result back. */
  readonly save: RemoteSave;

  constructor(core: SessionCore, access: SessionAccess, sync: SessionSync, backups: SessionBackups) {
    this.core = core;
    this.access = access;
    this.sync = sync;
    this.backups = backups;
    this.save = this.port();
  }

  private port(): RemoteSave {
    return {
      cadence: this.core.deps.allowDenseWrites === true ? "valuation-date" : "monthly",
      newCommandId: () => this.core.deps.newId(),

      backfill: (
        earlier: readonly BackfillStatement[],
        boundary: readonly FundCommand[],
        commandId: string,
        expectedRevision: string,
        expectedWorkbookId: string,
      ): Promise<RecordResult> =>
        this.writeRevision(
          commandId,
          (deps, token, workbook) =>
            backfillDirect(
              deps,
              token,
              workbook.id,
              { earlier, boundary, commandId, expectedRevision },
              this.core.deps.interpret,
            ),
          earlier.flatMap((item) => (item.source === undefined ? [] : [{ date: item.date, sheet: item.source.sheet }])),
          expectedWorkbookId,
        ),

      recoverRevision: (
        targetRevision: string,
        commandId: string,
        expectedRevision: string,
        expectedWorkbookId: string,
      ): Promise<RecordResult> =>
        this.writeRevision(
          commandId,
          (deps, token, workbook) =>
            recoverRevisionDirect(deps, token, workbook.id, { targetRevision, commandId, expectedRevision }),
          [],
          expectedWorkbookId,
          `recover ${targetRevision} ${expectedRevision}`,
        ),

      ...(this.core.deps.allowDenseWrites === true
        ? {
            revise: (change: StatementChange, commandId: string, expectedRevision: string): Promise<RecordResult> =>
              this.saveStatements(
                "Check the previous history change before changing a statement.",
                (deps, token, workbookId) =>
                  reviseDirect(deps, token, workbookId, { commandId, expectedRevision, change }),
                change.kind === "replace" && change.source !== undefined
                  ? [{ date: change.date, sheet: change.source.sheet }]
                  : [],
                change.kind === "undo" ? undefined : `${change.kind} ${change.of} ${expectedRevision}`,
              ),
          }
        : {}),

      record: (request: RecordRequest, commandId: string, expectedRevision: string): Promise<RecordResult> =>
        this.saveStatements(
          "Check the previous history change before saving another statement.",
          (deps, token, workbookId) =>
            commitDirect(
              deps,
              token,
              workbookId,
              {
                commandId,
                expectedRevision,
                statement: request.statement,
                date: request.date,
                commands: request.commands,
                ...(request.source === undefined ? {} : { source: request.source }),
              },
              this.core.deps.allowDenseWrites,
            ),
          request.source === undefined ? [] : [{ date: request.date, sheet: request.source.sheet }],
        ),

      attach: (items: readonly AttachItem[], commandId: string, expectedRevision: string): Promise<RecordResult> =>
        this.saveStatements(
          "Check the previous history change before attaching statements.",
          (deps, token, workbookId) => attachDirect(deps, token, workbookId, { commandId, expectedRevision, items }),
          items.map((item) => ({ date: item.date, sheet: item.source.sheet })),
        ),

      statementDates: async (): Promise<ReadonlySet<IsoDate> | null> => {
        const { workbook } = this.core.current;
        if (workbook === null) return null;
        const signed = await this.access.accessToken();
        if (!signed.ok) return null;
        const all = await readAllDirect(this.core.deps.rest, signed.token, workbook.id, true);
        return all.status === "ok" ? new Set(all.sources.map((source) => source.date)) : null;
      },

      check: async (commandId: string, expectedWorkbookId: string): Promise<CheckResult> => {
        const { workbook } = this.core.current;
        if (workbook === null) return { status: "cannot-tell", message: "There is no spreadsheet to check." };
        if (workbook.id !== expectedWorkbookId)
          return {
            status: "cannot-tell",
            message: "The account changed. Check this operation in its original workbook.",
          };
        const pending = this.core.deps.revisionPending?.load(workbook.id);
        if (pending !== undefined && !pending.ok)
          return { status: "cannot-tell", message: "The pending change on this device could not be read." };
        if (pending?.ok === true && pending.commandId !== null && pending.commandId !== commandId)
          return { status: "cannot-tell", message: "A different history change needs checking first." };
        const signed = await this.access.accessToken();
        if (!signed.ok)
          return { status: "cannot-tell", message: signInFailed(signed.reason, "The change was not checked.") };
        const outcome = await outcomeDirect(this.core.deps.rest, signed.token, workbook.id, commandId, true);
        switch (outcome.status) {
          case "not-found":
            if (pending?.ok === true && pending.commandId === commandId) {
              if (pending.predecessor === null) {
                // A write is sent only after its receipt took the predecessor. The receipt is judged again as it is
                // cleared, because another window may have sent the change while the spreadsheet was read.
                if (!this.core.deps.revisionPending?.clearUnsent(workbook.id, commandId))
                  return {
                    status: "cannot-tell",
                    message: "The change is not visible yet. Check again before making another change.",
                  };
                this.core.set({ ...this.core.current, pendingRevision: null });
                return { status: "not-recorded" };
              }
              const fenced = await fenceRevisionDirect(
                { rest: this.core.deps.rest, newRevision: this.core.deps.newId },
                signed.token,
                workbook.id,
                commandId,
                pending.predecessor,
              );
              if (fenced === "unknown")
                return {
                  status: "cannot-tell",
                  message: "The change could not yet be resolved. Check again before making another change.",
                };
              const read = await this.sync.readBack(workbook, signed.token);
              if (read.status !== "recorded")
                return {
                  status: "cannot-tell",
                  message: "The spreadsheet could not be reloaded. Check the change again.",
                };
              if (!this.core.deps.revisionPending?.clear(workbook.id, commandId))
                return { status: "cannot-tell", message: "The pending receipt could not be cleared on this device." };
              this.core.set({ ...this.core.current, pendingRevision: null });
              return fenced === "fenced" ? { status: "not-recorded" } : read;
            }
            return { status: "not-recorded" };
          case "damaged":
            return {
              status: "cannot-tell",
              message: `${outcome.message} Do not save anything else until your history is restored.`,
            };
          case "update-required":
            return { status: "cannot-tell", message: `${outcome.message} Then check whether the change was saved.` };
          case "unreachable":
            return {
              status: "cannot-tell",
              message: "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
            };
          case "committed": {
            const back = await this.sync.readBack(workbook, signed.token);
            if (back.status === "recorded" && pending?.ok === true && pending.commandId === commandId) {
              if (!this.core.deps.revisionPending?.clear(workbook.id, commandId))
                return {
                  status: "cannot-tell",
                  message: "The change is saved, but its pending receipt could not be cleared on this device.",
                };
              this.core.set({ ...this.core.current, pendingRevision: null });
            }
            return back.status === "recorded" ? back : { status: "saved-not-reloaded" };
          }
        }
      },
    };
  }

  /** One statement write that needs no recovery receipt: sign in, send once, then read the result back. */
  private async saveStatements(
    blocked: string,
    send: (deps: DirectDeps, token: string, workbookId: string) => Promise<RemoteCommit>,
    mirror: readonly Mirror[],
    hardToUndo?: string,
  ): Promise<RecordResult> {
    const generation = this.core.generation;
    const { workbook } = this.core.current;
    if (workbook === null)
      return { status: "not-saved", message: "Continue with Google first, so there is somewhere to save to." };
    if (this.revisionBlocked(workbook.id)) return { status: "not-saved", message: blocked };
    const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
    if (!signed.ok) return { status: "not-saved", message: signInFailed(signed.reason, "Nothing was saved.") };
    if (generation !== this.core.generation)
      return {
        status: "not-saved",
        message:
          "The account changed before saving. Nothing was submitted. Review the selected account before continuing.",
      };
    const held = await this.withoutBackup(hardToUndo, workbook, signed.token);
    if (held !== null) return held;
    const commit = await send(
      { rest: this.core.deps.rest, newRevision: this.core.deps.newId },
      signed.token,
      workbook.id,
    );
    if (generation !== this.core.generation) return ACCOUNT_CHANGED_DURING_SAVE;
    if (landed(commit)) return this.sync.readBack(workbook, signed.token, mirror);
    if (commit.status !== "stale") return notCommitted(commit);
    await this.sync.load(workbook, signed.token, false, generation);
    return { status: "stale" };
  }

  /**
   * A change that is hard to undo has a backup made first. Without one it is held back once and the person is told; the same
   * change pressed again tries for a backup again, and then goes ahead either way.
   */
  private async withoutBackup(
    change: string | undefined,
    workbook: Workbook,
    token: string,
  ): Promise<RecordResult | null> {
    if (change === undefined) return null;
    const { generation } = this.core;
    const problem = await this.backups.before(workbook, token, generation);
    if (generation !== this.core.generation)
      return { status: "not-saved", message: "The account changed before saving. Nothing was submitted." };
    const told = this.toldWithout === change;
    this.toldWithout = problem === null || told ? null : change;
    return problem === null || told ? null : { status: "not-saved", message: NO_BACKUP_TEXT };
  }

  private revisionBlocked(workbookId: string): boolean {
    const pending = this.core.deps.revisionPending?.load(workbookId);
    return pending !== undefined && (!pending.ok || pending.commandId !== null);
  }

  private async writeRevision(
    commandId: string,
    action: (deps: DirectDeps, token: string, workbook: Workbook) => ReturnType<typeof backfillDirect>,
    mirror: readonly Mirror[] = [],
    expectedWorkbookId?: string,
    hardToUndo?: string,
  ): Promise<RecordResult> {
    const generation = this.core.generation;
    const { workbook } = this.core.current;
    if (workbook === null)
      return { status: "not-saved", message: "Continue with Google first, so there is somewhere to save to." };
    if (expectedWorkbookId !== undefined && workbook.id !== expectedWorkbookId) return { status: "stale" };
    const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
    if (!signed.ok) return { status: "not-saved", message: signInFailed(signed.reason, "Nothing was saved.") };
    if (generation !== this.core.generation)
      return { status: "not-saved", message: "The account changed before saving. Nothing was submitted." };
    const held = await this.withoutBackup(hardToUndo, workbook, signed.token);
    if (held !== null) return held;
    if (this.core.deps.revisionPending === undefined || !this.core.deps.revisionPending.begin(workbook.id, commandId))
      return {
        status: "not-saved",
        message:
          "The previous history change needs checking, or this device cannot keep a recovery receipt. Nothing was submitted.",
      };
    this.core.set({ ...this.core.current, pendingRevision: commandId });
    let result: RemoteCommit;
    try {
      result = await action(
        {
          rest: this.core.deps.rest,
          newRevision: this.core.deps.newId,
          beforeRevisionWrite: (fingerprint) =>
            this.core.deps.revisionPending?.prepare(workbook.id, commandId, fingerprint) ?? false,
        },
        signed.token,
        workbook,
      );
    } catch {
      return {
        status: "unknown",
        message: "This may or may not have been saved. Check what happened before trying again.",
      };
    }
    if (generation !== this.core.generation) return ACCOUNT_CHANGED_DURING_SAVE;
    if (result.status !== "unknown" && result.status !== "committed" && result.status !== "already-committed") {
      if (!this.core.deps.revisionPending.clear(workbook.id, commandId))
        return {
          status: "unknown",
          message: "The pending receipt could not be cleared. Check the change before continuing.",
        };
      this.core.set({ ...this.core.current, pendingRevision: null });
    }
    if (result.status === "stale") {
      await this.sync.load(workbook, signed.token, false, generation);
      return { status: "stale" };
    }
    if (!landed(result)) return notCommitted(result);
    const read = await this.sync.readBack(workbook, signed.token, mirror);
    if (read.status !== "recorded") return read;
    if (!this.core.deps.revisionPending.clear(workbook.id, commandId))
      return {
        status: "unknown",
        message:
          "The change was saved, but its pending receipt could not be cleared. Check the change before continuing.",
      };
    this.core.set({ ...this.core.current, pendingRevision: null });
    return read;
  }
}
