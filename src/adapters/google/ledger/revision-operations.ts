import { prepareBackfillReview, type BackfillStatement } from "../../../applications/import/backfill-review";
import type { InterpretStatement } from "../../../applications/import/rebuild";
import type { LedgerStore, ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import type { FundCommand } from "../../../core/statements/import-plan";
import { toStoredSheet } from "../../../core/statements/raw-sheet";
import { RowLedgerStore } from "../../ledger/row-ledger-store";
import type { StatementChange } from "../../../applications/import/import-model";
import type { SourceRecord } from "../../../applications/import/statement-source";
import { type LedgerState, validateLedger } from "../../../core/portfolio/ledger";
import { changeStatement, historyBefore } from "../../../core/statements/statement-change";
import { applyImport } from "../../../core/statements/import-plan";
import { DenseStore } from "./dense-store";
import { type Operation, type Outcome, rejected, unwritten, written } from "./operation-outcome";

/** A store read that did not come back ok: damaged data stays damaged, anything else is a refusal. */
function unreadable(read: { readonly status: string; readonly message: string }): Outcome {
  return unwritten(
    read.status === "damaged"
      ? { status: "damaged", message: read.message }
      : { status: "refused", message: read.message },
  );
}

/** The row store and its current state, or the outcome to report when either is unavailable. */
function openLedger(environment: ServiceEnvironment) {
  const store = environment.store;
  if (!(store instanceof RowLedgerStore))
    return unwritten({
      status: "damaged",
      message: "The revision store is unavailable.",
    });
  const loaded = store.load();
  return loaded.status === "ok" ? { store, state: loaded.state } : unreadable(loaded);
}

/** A repeated command id replays or conflicts; a moved revision is stale; otherwise the request may proceed. */
function settled(
  open: { readonly store: Pick<LedgerStore, "findCommand">; readonly state: LedgerState },
  request: { readonly commandId: string; readonly expectedRevision: string },
  hash: string,
  reusedMessage: string,
): Outcome | null {
  const existing = open.store.findCommand(request.commandId);
  if (existing !== null)
    return existing.requestHash === hash
      ? unwritten({ status: "already-committed", revision: existing.revision })
      : rejected(reusedMessage);
  return open.state.revision === request.expectedRevision ? null : unwritten({ status: "stale" });
}

/** Runs the publish; a throw is known not to have sent anything. */
function publishing(revision: string, failureMessage: string, publish: () => void): Outcome {
  try {
    publish();
  } catch {
    return rejected(failureMessage);
  }
  return written(revision);
}

export function recoverOperation(
  deps: { readonly newRevision: () => string },
  request: {
    readonly commandId: string;
    readonly expectedRevision: string;
    readonly targetRevision: string;
  },
): Operation {
  return (environment) => {
    const open = openLedger(environment);
    if ("result" in open) return open;
    const { store } = open;
    const hash = sha256Hex(
      canonicalJson({
        kind: "recover-revision",
        targetRevision: request.targetRevision,
        expectedRevision: request.expectedRevision,
      }),
    );
    const early = settled(open, request, hash, "This recovery identifier was already used for another request.");
    if (early !== null) return early;
    if (request.commandId.trim() === "" || request.targetRevision.trim() === "")
      return rejected("The recovery request is incomplete.");
    const target = store.loadRevision(request.targetRevision);
    if (target.status !== "ok") return unwritten({ status: "damaged", message: target.message });
    const revision = deps.newRevision();
    return publishing(revision, "The recovery could not be prepared. Nothing was sent.", () => {
      store.publishWithSources(
        { ...target.state, revision },
        { commandId: request.commandId, revision, requestHash: hash },
        target.sources,
        target.recoveryTarget ?? null,
      );
    });
  };
}

export function backfillOperation(
  deps: { readonly newRevision: () => string },
  request: {
    readonly commandId: string;
    readonly expectedRevision: string;
    readonly earlier: readonly BackfillStatement[];
    readonly boundary: readonly FundCommand[];
  },
  interpret: InterpretStatement,
): Operation {
  return (environment) => {
    const open = openLedger(environment);
    if ("result" in open) return open;
    const { store, state } = open;
    const normalized = request.earlier.map((item) => ({
      date: item.date,
      statement: item.statement,
      commands: item.commands,
      ...(item.source === undefined
        ? {}
        : {
            source: {
              sheetName: item.source.sheetName,
              sheet: toStoredSheet(item.source.sheet),
            },
          }),
    }));
    const hash = sha256Hex(
      canonicalJson({
        kind: "backfill",
        expectedRevision: request.expectedRevision,
        earlier: normalized,
        boundary: request.boundary,
      }),
    );
    const early = settled(open, request, hash, "This import identifier was already used for another request.");
    if (early !== null) return early;
    if (request.commandId.trim() === "") return rejected("The import identifier is missing.");
    const sources = store.loadSources();
    if (sources.status !== "ok") return unreadable(sources);
    const revision = deps.newRevision();
    const candidate = prepareBackfillReview(
      state,
      sources.sources,
      request.earlier,
      request.boundary,
      revision,
      request.commandId,
      interpret,
    );
    if (!candidate.ok) return rejected(candidate.message);
    return publishing(revision, "The import could not be prepared. Nothing was sent.", () => {
      store.publishWithSources(
        candidate.ledger,
        { commandId: request.commandId, revision, requestHash: hash },
        candidate.sources,
        state.revision,
      );
    });
  };
}

/** Deletes or corrects a saved statement, or puts back what the last such change took out. */
export function reviseOperation(
  deps: { readonly newRevision: () => string },
  request: {
    readonly commandId: string;
    readonly expectedRevision: string;
    readonly change: StatementChange;
  },
): Operation {
  return (environment) => {
    const store = environment.store;
    if (!(store instanceof DenseStore))
      return unwritten({ status: "damaged", message: "The revision store is unavailable." });
    const loaded = store.load();
    if (loaded.status !== "ok") return unreadable(loaded);
    const { change, commandId } = request;
    const hash = sha256Hex(
      canonicalJson({
        kind: "revise-statement",
        expectedRevision: request.expectedRevision,
        change:
          change.kind === "replace" && change.source !== undefined
            ? {
                ...change,
                source: { sheetName: change.source.sheetName, sheet: toStoredSheet(change.source.sheet) },
              }
            : change,
      }),
    );
    const early = settled(
      { store, state: loaded.state },
      request,
      hash,
      "This change identifier was already used for another request.",
    );
    if (early !== null) return early;
    if (commandId.trim() === "") return rejected("The change identifier is missing.");

    const revision = deps.newRevision();
    const receipt = { commandId, revision, requestHash: hash };
    const failed = "The change could not be prepared. Nothing was sent.";
    const state = loaded.state;
    const revise = (next: LedgerState, kept: number, supersedes: boolean, source?: SourceRecord): Outcome =>
      publishing(revision, failed, () => {
        store.revise(next, receipt, kept, supersedes, source);
      });

    if (change.kind === "undo") {
      const back = store.takenBack();
      if (back === null) return rejected("There is no removed or replaced statement to put back.");
      const base = historyBefore(state, back.kept);
      const next = {
        revision,
        funds: [...base.funds, ...back.funds],
        snapshots: [...base.snapshots, ...back.snapshots],
      };
      if (validateLedger(next, "valuation-date").length > 0) return rejected(failed);
      const source = back.source === undefined ? undefined : { ...back.source, commandId };
      if (state.snapshots.length > back.kept) return revise(next, back.kept, back.replaced, source);
      return publishing(revision, failed, () => {
        store.publish(next, receipt, source === undefined ? [] : [source]);
      });
    }

    const index = state.snapshots.findIndex((snapshot) => snapshot.date === change.of);
    if (index < 0) return rejected("That statement is no longer saved.");
    let replacement: LedgerState | null = null;
    if (change.kind === "replace") {
      const before = historyBefore(state, index);
      const applied = applyImport(before, change.statement, change.date, change.commands, revision, "valuation-date");
      if (!applied.ok)
        return unwritten({
          status: "rejected",
          messages: applied.issues.map((issue) => issue.message).slice(0, 10),
        });
      replacement = applied.state;
    }
    const changed = changeStatement(state, change.of, replacement, revision);
    if (!changed.ok) return rejected(changed.message);
    return revise(
      changed.state,
      index,
      true,
      change.kind !== "replace" || change.source === undefined
        ? undefined
        : {
            date: change.date,
            commandId,
            sheetName: change.source.sheetName,
            commands: change.commands,
            sheet: toStoredSheet(change.source.sheet),
          },
    );
  };
}
