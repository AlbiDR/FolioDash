import type {
  CommandReceipt,
  LedgerStore,
  LoadResult,
  SourcesResult,
} from "../../../applications/ledger/ledger-service";
import type { SourceRecord } from "../../../applications/import/statement-source";
import type { LedgerState } from "../../../core/portfolio/ledger";
import {
  type DenseHistory,
  type TakenBack,
  containsDenseRevision,
  prepareDenseAppend,
  prepareDenseRestore,
  readDenseHistory,
} from "../../ledger/dense-ledger-rows";
import { prepareDenseRevise } from "../../ledger/dense-ledger-revise";
import { DENSE_ORDERED_SCHEMA } from "../../ledger/row-ledger-record";
import { DamagedLedger, LedgerUpdateRequired } from "../../ledger/row-ledger-decode";
import type { RowLedgerStore } from "../../ledger/row-ledger-store";
import type { BufferedRowSheet } from "./buffered-row-sheet";

/** Format-aware store for checked reads and explicitly enabled append or device recovery. */
export class DenseStore implements LedgerStore {
  private readonly legacy: RowLedgerStore;
  private readonly upgraded: boolean;
  private checked: DenseHistory | null = null;

  constructor(
    private readonly sheet: BufferedRowSheet,
    private readonly kind: "append" | "restore" = "append",
  ) {
    this.legacy = sheet.monthlyStore();
    this.upgraded = containsDenseRevision(sheet.readRows());
  }

  private history(): DenseHistory {
    return (this.checked ??= readDenseHistory(this.sheet.readRows()));
  }

  load(): LoadResult {
    if (!this.upgraded && this.checked === null) return this.legacy.load();
    try {
      const { state, ignoredTrailingRows } = this.history();
      return { status: "ok", state, ignoredTrailingRows };
    } catch (error) {
      if (error instanceof DamagedLedger) return { status: "damaged", message: error.message };
      if (error instanceof LedgerUpdateRequired) return { status: "update-required", message: error.message };
      throw error;
    }
  }

  findCommand(commandId: string): CommandReceipt | null {
    return this.upgraded || this.checked !== null
      ? (this.history().receipts.get(commandId) ?? null)
      : this.legacy.findCommand(commandId);
  }

  loadSources(): SourcesResult {
    if (!this.upgraded && this.checked === null) return this.legacy.loadSources();
    const loaded = this.load();
    return loaded.status === "ok" ? { status: "ok", sources: this.history().sources } : loaded;
  }

  publish(next: LedgerState, receipt: CommandReceipt, sources: readonly SourceRecord[] = []): void {
    if (this.kind === "restore") {
      const pending = prepareDenseRestore(this.history(), next, receipt, DENSE_ORDERED_SCHEMA);
      this.sheet.appendRows(pending);
      this.checked = readDenseHistory(this.sheet.readRows());
    } else {
      if (sources.length > 1) throw new Error("A dense append can retain only its own bank statement.");
      const previous = this.history();
      const append = prepareDenseAppend(previous, next, receipt, sources[0], DENSE_ORDERED_SCHEMA);
      this.sheet.appendRows(append.rows);
      this.checked = {
        takenBack: null,
        ...append.head,
        sources: [...previous.sources, ...sources],
        ignoredTrailingRows: 0,
      };
    }
  }

  /** Takes back every observation from `kept` on and appends `next`'s in their place, as one write. */
  revise(next: LedgerState, receipt: CommandReceipt, kept: number, supersedes: boolean, source?: SourceRecord): void {
    this.sheet.appendRows(prepareDenseRevise(this.history(), next, receipt, kept, supersedes, source));
    this.checked = readDenseHistory(this.sheet.readRows());
  }

  /** What the latest change took back, or `null` when the latest change took nothing back. */
  takenBack(): TakenBack | null {
    return containsDenseRevision(this.sheet.readRows()) ? this.history().takenBack : null;
  }
}

export function compatibleStore(sheet: BufferedRowSheet): LedgerStore {
  return containsDenseRevision(sheet.readRows()) ? new DenseStore(sheet) : sheet.monthlyStore();
}
