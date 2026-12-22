import type { SourceRecord } from "../../applications/import/statement-source";
import type { BackfillStatement } from "../../applications/import/backfill-review";
import type { InterpretStatement } from "../../applications/import/rebuild";
import type { FundCommand } from "../../core/statements/import-plan";
import type { CallFailure, Workbook } from "../../applications/session/session-model";
import {
  type AttachRequest,
  type CommitRequest,
  type LedgerReadFailure,
  attachStatements,
  commitStatement,
} from "../../applications/ledger/ledger-service";
import { rawGrid } from "../../applications/ledger/sheet-grid";
import { readableView, previousReadableViews } from "../../applications/ledger/readable-view";
import type { Grid } from "../../applications/ledger/sheet-grid";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { type LedgerState } from "../../core/portfolio/ledger";
import type { IsoDate } from "../../core/values/iso-date";
import type { RawSheet } from "../../core/statements/raw-sheet";
import { sha256Hex } from "../../core/integrity/sha256";
import { RowLedgerStore } from "../ledger/row-ledger-store";
import { type GridTab, createWorkbook, findWorkbook, writeGridTabs, type WorkbookIdentity } from "./google-workbook";
import { readLedgerRows, tidyLedgerTab as tidyTab } from "./workbook/ledger-rows";
import { storeOf } from "./ledger/buffered-row-sheet";
import { backfillOperation, recoverOperation, reviseOperation } from "./ledger/revision-operations";
import { DenseStore, compatibleStore } from "./ledger/dense-store";
import { outcomeOf, rejected, unwritten, written } from "./ledger/operation-outcome";
import { writeOnce } from "./ledger/write-once";
import type { RemoteCommit, RemoteOutcome, RemoteRead } from "./ledger-results";
import { VIEW_TAB } from "./sheets-layout";
import type { RestClient } from "./rest";

export interface DirectDeps {
  readonly rest: RestClient;
  readonly newRevision: () => string;
  readonly workbookIdentity?: WorkbookIdentity;
  /** Persist the predecessor fingerprint before a revision-changing write is sent. */
  readonly beforeRevisionWrite?: (fingerprint: string) => boolean;
}

export type EnsureResult =
  | { readonly status: "ready"; readonly workbook: Workbook; readonly created: boolean; readonly tagged: boolean }
  | { readonly status: "call-failed"; readonly failure: CallFailure };

/** Finds the person's spreadsheet, or creates it. This is the whole of "starting a portfolio from scratch". */
export async function ensureWorkbook(
  rest: RestClient,
  accessToken: string,
  identity?: WorkbookIdentity,
): Promise<EnsureResult> {
  const found = await findWorkbook(rest, accessToken, identity);
  if (!found.ok) return { status: "call-failed", failure: found.failure };
  if (found.value !== null) return { status: "ready", workbook: found.value, created: false, tagged: true };
  const created = await createWorkbook(rest, accessToken, identity);
  if (!created.ok) return { status: "call-failed", failure: created.failure };
  return {
    status: "ready",
    workbook: { id: created.value.id, url: created.value.url },
    created: true,
    tagged: created.value.tagged,
  };
}

/** Reads and checks the ledger. A damaged ledger is reported as damaged and never shown. */
export async function readDirect(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
  compatible = false,
): Promise<RemoteRead> {
  const tab = await readLedgerRows(rest, accessToken, workbookId);
  if (!tab.ok) {
    return tab.failure === "not-found"
      ? { status: "workbook-unavailable" }
      : { status: "call-failed", failure: tab.failure, message: null };
  }
  if ("notALedger" in tab.value)
    return { status: "refused", message: "This is not a FolioDash spreadsheet, so it was not changed." };
  const { sheet, store } = storeOf(tab.value.rows);
  const selected = compatible ? compatibleStore(sheet) : store;
  const loaded = selected.load();
  if (loaded.status !== "ok") return loaded;
  const recoveryTarget = selected instanceof RowLedgerStore ? selected.recoveryTarget() : null;
  const sources = selected.loadSources();
  const back = selected instanceof DenseStore ? selected.takenBack() : null;
  return {
    status: "ok",
    state: loaded.state,
    ignoredTrailingRows: loaded.ignoredTrailingRows,
    ...(recoveryTarget === null ? {} : { recoveryTarget }),
    ...(back === null ? {} : { takenBack: { date: back.snapshot.date, replaced: back.replaced } }),
    ...(sources.status === "ok"
      ? { sourceDates: sources.sources.map((source) => source.date), sources: sources.sources }
      : {}),
  };
}

/** Advance the elected monthly head to rule out a delayed revision from its earlier predecessor. */
export async function fenceRevisionDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  commandId: string,
  predecessor: string,
): Promise<"fenced" | "committed" | "unknown"> {
  if (!/^[0-9a-f]{64}$/u.test(predecessor)) return "unknown";
  const fenceId = `fence-${commandId}`;
  const fenceHash = sha256Hex(canonicalJson({ commandId, predecessor }));
  const result = await writeOnce(
    { rest: deps.rest, newRevision: deps.newRevision },
    accessToken,
    workbookId,
    ({ store }) => {
      const current = store.load();
      if (current.status !== "ok") return unwritten({ status: "refused", message: current.message });
      const existing = store.findCommand(commandId);
      if (existing !== null) return unwritten({ status: "already-committed", revision: existing.revision });
      const priorFence = store.findCommand(fenceId);
      if (priorFence !== null)
        return priorFence.requestHash === fenceHash
          ? unwritten({ status: "already-committed", revision: priorFence.revision })
          : rejected("The safety receipt does not match the pending revision.");
      const revision = deps.newRevision();
      store.publish({ ...current.state, revision }, { commandId: fenceId, revision, requestHash: fenceHash });
      return written(revision);
    },
  );
  if (result.status !== "committed" && result.status !== "already-committed" && result.status !== "stale")
    return "unknown";
  const after = await readLedgerRows(deps.rest, accessToken, workbookId);
  if (!after.ok || "notALedger" in after.value) return "unknown";
  const checked = storeOf(after.value.rows).store;
  if (checked.load().status !== "ok") return "unknown";
  if (checked.findCommand(commandId) !== null) return "committed";
  return checked.findCommand(fenceId)?.requestHash === fenceHash ? "fenced" : "unknown";
}

/** Saves one reviewed statement. */
export function commitDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  request: CommitRequest,
  allowDenseWrites = false,
): Promise<RemoteCommit> {
  return writeOnce(
    deps,
    accessToken,
    workbookId,
    (environment) => {
      const outcome = commitStatement(environment, request, allowDenseWrites ? "valuation-date" : "monthly");
      return outcomeOf(
        outcome.status === "rejected"
          ? { status: "rejected", messages: outcome.issues.map((issue) => issue.message).slice(0, 10) }
          : outcome,
      );
    },
    allowDenseWrites ? (sheet) => new DenseStore(sheet) : undefined,
  );
}

/**
 * Attaches bank statements to months that are already saved, in one request. The
 * saved figures do not change, and a statement that does not reproduce them is refused.
 */
export function attachDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  request: AttachRequest,
): Promise<RemoteCommit> {
  return writeOnce(deps, accessToken, workbookId, (environment) => outcomeOf(attachStatements(environment, request)));
}

/** Restore a reviewed historical revision as a new revision, including its bank sources. */
export function recoverRevisionDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  request: { readonly commandId: string; readonly expectedRevision: string; readonly targetRevision: string },
): Promise<RemoteCommit> {
  return writeOnce(deps, accessToken, workbookId, recoverOperation(deps, request));
}

/** Save a reviewed prefix and its replacement source decisions as one guarded revision. */
export function backfillDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  request: {
    readonly commandId: string;
    readonly expectedRevision: string;
    readonly earlier: readonly BackfillStatement[];
    readonly boundary: readonly FundCommand[];
  },
  interpret: InterpretStatement,
): Promise<RemoteCommit> {
  return writeOnce(deps, accessToken, workbookId, backfillOperation(deps, request, interpret));
}

/** Removes, replaces or puts back the latest statement as one guarded revision. */
export function reviseDirect(
  deps: DirectDeps,
  accessToken: string,
  workbookId: string,
  request: Parameters<typeof reviseOperation>[1],
): Promise<RemoteCommit> {
  return writeOnce(deps, accessToken, workbookId, reviseOperation(deps, request), (sheet) => new DenseStore(sheet));
}

/** Resolves a lost answer by reading the sheet. It writes nothing. */
export async function outcomeDirect(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
  commandId: string,
  compatible = false,
): Promise<RemoteOutcome> {
  const tab = await readLedgerRows(rest, accessToken, workbookId);
  if (!tab.ok || "notALedger" in tab.value) return { status: "unreachable" };
  const { sheet, store: legacy } = storeOf(tab.value.rows);
  const store = compatible ? compatibleStore(sheet) : legacy;
  const loaded = store.load();
  if (loaded.status !== "ok") return loaded;
  return store.findCommand(commandId) === null ? { status: "not-found" } : { status: "committed" };
}

export { restoreDirect } from "./ledger/device-restore";
export type { RestoreResult } from "./ledger/device-restore";

/** Refreshes the readable tab. Best effort: a failure here never affects the saved records. */
export async function refreshView(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
  state: LedgerState,
): Promise<boolean> {
  const written = await writeGridTabs(rest, accessToken, workbookId, [
    { title: VIEW_TAB, grid: readableView(state), legacyGrids: () => previousReadableViews(state) },
  ]);
  return written.ok;
}

/** The tab that mirrors one month's bank statement, named like the earlier workbook's Bank tabs. */
export function statementTabTitle(date: IsoDate): string {
  return `Bank ${date}`;
}

/** Turns a bank statement into the tab shown for it; the bank-specific reading is supplied by the caller. */
export type PresentStatement = (sheet: RawSheet) => Grid;

/** The readable tab for one month's statement, ready for one batch with any other tabs. Best effort: the exact statement is already in the ledger. */
export function statementTab(
  month: { readonly date: IsoDate; readonly sheet: RawSheet },
  present: PresentStatement,
): GridTab {
  return { title: statementTabTitle(month.date), grid: present(month.sheet), legacyGrids: [rawGrid(month.sheet)] };
}

/** Hides the ledger tab if it is showing and trims its unused columns. Best effort. */
export function tidyLedgerTab(rest: RestClient, accessToken: string, workbookId: string): Promise<boolean> {
  return tidyTab(rest, accessToken, workbookId);
}

export type ReadAll =
  | {
      readonly status: "ok";
      readonly state: LedgerState;
      readonly sources: readonly SourceRecord[];
      readonly ignoredTrailingRows: number;
    }
  | LedgerReadFailure
  | { readonly status: "unavailable"; readonly failure: CallFailure | "missing" | "not-a-ledger" };

/** Reads the ledger and every stored statement, each checked, in one pass over the rows. */
export async function readAllDirect(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
  compatible = false,
): Promise<ReadAll> {
  const tab = await readLedgerRows(rest, accessToken, workbookId);
  if (!tab.ok) return { status: "unavailable", failure: tab.failure === "not-found" ? "missing" : tab.failure };
  if ("notALedger" in tab.value) return { status: "unavailable", failure: "not-a-ledger" };
  const { sheet, store: legacy } = storeOf(tab.value.rows);
  const store = compatible ? compatibleStore(sheet) : legacy;
  const loaded = store.load();
  if (loaded.status !== "ok") return loaded;
  const sources = store.loadSources();
  if (sources.status !== "ok") return sources;
  return {
    status: "ok",
    state: loaded.state,
    sources: sources.sources,
    ignoredTrailingRows: loaded.ignoredTrailingRows,
  };
}
