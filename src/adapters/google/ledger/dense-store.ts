import type {
  CommandReceipt,
  LedgerStore,
  LoadResult,
  SourcesResult,
} from "../../../applications/ledger/ledger-service";
import type { SourceRecord } from "../../../applications/import/statement-source";
import { type LedgerState, hasDenseHistory } from "../../../core/portfolio/ledger";
import {
  type DenseHistory,
  containsDenseRevision,
  prepareDenseAppend,
  prepareDenseRestore,
  readDenseHistory,
} from "../../ledger/dense-ledger-rows";
import { DamagedLedger, LedgerUpdateRequired } from "../../ledger/row-ledger-decode";
import { type RowSheet, RowLedgerStore } from "../../ledger/row-ledger-store";

/** Format-aware store for checked reads and explicitly enabled append or device recovery. */
export class DenseStore implements LedgerStore {
  private readonly legacy: RowLedgerStore;
  private readonly upgraded: boolean;
  private checked: DenseHistory | null = null;

  constructor(
    private readonly sheet: RowSheet,
    private readonly kind: "append" | "restore" = "append",
  ) {
    this.legacy = new RowLedgerStore(sheet);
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
      const pending = prepareDenseRestore(this.history(), next, receipt);
      this.sheet.appendRows(pending);
      this.checked = readDenseHistory(this.sheet.readRows());
    } else if (this.upgraded || hasDenseHistory(next)) {
      if (sources.length > 1) throw new Error("A dense append can retain only its own bank statement.");
      const previous = this.history();
      const append = prepareDenseAppend(previous, next, receipt, sources[0]);
      this.sheet.appendRows(append.rows);
      this.checked = {
        ...append.head,
        sources: [...previous.sources, ...sources],
        ignoredTrailingRows: 0,
      };
    } else {
      this.legacy.publish(next, receipt, sources);
    }
  }
}

export function compatibleStore(sheet: RowSheet): LedgerStore {
  return containsDenseRevision(sheet.readRows()) ? new DenseStore(sheet) : new RowLedgerStore(sheet);
}
