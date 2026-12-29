import type { LedgerStore, ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { toStoredSheet } from "../../../core/statements/raw-sheet";
import { RowLedgerStore } from "../../ledger/row-ledger-store";
import type { RecordRequest, StatementChange } from "../../../applications/import/import-model";
import type { SourceRecord } from "../../../applications/import/statement-source";
import { type Fund, type LedgerState, type Snapshot, validateLedger } from "../../../core/portfolio/ledger";
import { insertStatement } from "../../../core/statements/insertion";
import {
  amendStatements,
  changeStatement,
  decisionsFor,
  historyBefore,
} from "../../../core/statements/statement-change";
import { type FundCommand, applyImport } from "../../../core/statements/import-plan";
import { ZERO_CENTS } from "../../../core/values/money";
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

/**
 * The decisions of a corrected statement. A corrected value, and any change to which funds it holds, is recorded as the
 * person's, since the statement kept beside it still says what it said.
 */
function keptDecisions(
  was: Snapshot,
  snapshot: Snapshot,
  funds: readonly Fund[],
  earlier: readonly FundCommand[],
): readonly FundCommand[] {
  const decided = decisionsFor(snapshot, earlier).map((command): FundCommand => {
    const before = was.holdings[command.isin];
    const now = snapshot.holdings[command.isin];
    if (now === undefined) return command;
    if (before === undefined) {
      const name = funds.find((fund) => fund.isin === command.isin)?.name;
      return { ...command, ...(name === undefined ? {} : { name }), byHand: "listed", correctedValue: now.value };
    }
    if (before.status !== now.status) return { ...command, byHand: "listed", correctedValue: now.value };
    return now.value === before.value ? command : { ...command, correctedValue: now.value };
  });
  const takenOff = Object.keys(was.holdings)
    .filter((isin) => !(isin in snapshot.holdings))
    .map((isin): FundCommand => {
      const listedAs = earlier.find((command) => command.isin === isin)?.listedAs;
      return {
        isin,
        action: "Add",
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
        comment: "",
        ...(listedAs === undefined ? {} : { listedAs }),
        byHand: "left-out",
      };
    });
  return [...decided, ...takenOff];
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

/** The bank statement kept with a statement that was reviewed, where it has one. */
function sourceOf(request: RecordRequest, commandId: string): SourceRecord | undefined {
  const { date, source, commands } = request;
  return source === undefined
    ? undefined
    : { date, commandId, sheetName: source.sheetName, commands, sheet: toStoredSheet(source.sheet) };
}

/** Adds a statement before a saved one, deletes, amends or corrects a saved one, or puts back what the last such change took out. */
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
          (change.kind === "replace" || change.kind === "insert") && change.source !== undefined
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

    if (change.kind === "insert") {
      const inserted = insertStatement(state, change, revision);
      return inserted.ok
        ? revise(inserted.state, inserted.index, false, sourceOf(change, commandId))
        : unwritten({ status: "rejected", messages: inserted.messages.slice(0, 10) });
    }

    if (change.kind === "amend") {
      const amended = amendStatements(state, change.of, change.funds, revision, change.date, change.changes);
      if (!amended.ok) return rejected(amended.message);
      const kept = amended.state.snapshots.findIndex((snapshot) => snapshot.date === (change.date ?? change.of));
      // The bank statement stays; the decisions kept with it are brought up to date, so a check still agrees.
      const read = store.loadSources();
      if (read.status !== "ok") return unreadable(read);
      const old = read.sources.find((source) => source.date === change.of);
      const snapshot = amended.state.snapshots[kept];
      const was = state.snapshots.find((saved) => saved.date === change.of);
      if (old === undefined || snapshot === undefined || was === undefined) return revise(amended.state, kept, true);
      // The kept statement lists this ISIN for a fund the history knows by name, so it cannot also be a new fund.
      const taken = old.commands.some(
        ({ byHand, listedAs }) =>
          byHand !== "left-out" &&
          listedAs !== undefined &&
          snapshot.holdings[listedAs] !== undefined &&
          was.holdings[listedAs] === undefined,
      );
      if (taken) return rejected("That fund is already on this statement under another name.");
      const commands = keptDecisions(was, snapshot, amended.state.funds, old.commands);
      const source = { ...old, date: snapshot.date, commandId, commands };
      return revise(amended.state, kept, true, source);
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
    return revise(changed.state, index, true, change.kind === "replace" ? sourceOf(change, commandId) : undefined);
  };
}
