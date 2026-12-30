import type {
  ConnectOutcome,
  SheetStatus,
  VerifyOutcome,
  Workbook,
} from "../../../../../applications/session/session-model";
import {
  ensureWorkbook,
  readAllDirect,
  readDirect,
  statementTabTitle,
  tidyLedgerTab,
} from "../../../../../adapters/google/direct-ledger";
import { statementUnits, verifyRebuild } from "../../../../../applications/import/rebuild";
import type { SourceRecord } from "../../../../../applications/import/statement-source";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { RawSheet } from "../../../../../core/statements/raw-sheet";
import { canonicalJson } from "../../../../../core/integrity/canonical-json";
import { EMPTY_LEDGER, hasDenseHistory } from "../../../../../core/portfolio/ledger";
import type { RecordResult } from "../../../../../applications/import/import-model";
import { NEEDS } from "./session-policy";
import type { SessionAccess } from "./session-access";
import type { SessionCore, SessionFeatures } from "./session-core";
import type { SessionTidy } from "./session-tidy";
import type { SessionFolder } from "./session-folder";
import type { SessionArchive } from "./session-archive";
import type { SessionBackups } from "./session-backups";
import type { SessionPrices } from "./session-prices";
import type { SessionSheets } from "./session-sheets";
import { replacementOf } from "../../../../../adapters/google/workbook/backup-restore";
import { DEFAULT_IDENTITY } from "../../../../../adapters/google/google-workbook";

const AUTO_CHECK_MINIMUM_MILLISECONDS = 30_000;

/** Reading the spreadsheet: connecting, loading, refreshing, reading back after a save and checking the history. */
export class SessionSync {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly tidy: SessionTidy;
  private readonly folder: SessionFolder;
  private readonly archive: SessionArchive;
  private readonly backups: SessionBackups;
  private readonly prices: SessionPrices;
  private readonly sheets: SessionSheets;
  private readonly features: SessionFeatures;
  syncSequence = 0;
  freshness: Promise<void> | null = null;
  verifying: Promise<VerifyOutcome> | null = null;

  constructor(
    core: SessionCore,
    access: SessionAccess,
    tidy: SessionTidy,
    folder: SessionFolder,
    behind: {
      readonly archive: SessionArchive;
      readonly backups: SessionBackups;
      readonly prices: SessionPrices;
      readonly sheets: SessionSheets;
    },
    features: SessionFeatures,
  ) {
    this.core = core;
    this.access = access;
    this.tidy = tidy;
    this.folder = folder;
    this.archive = behind.archive;
    this.backups = behind.backups;
    this.prices = behind.prices;
    this.sheets = behind.sheets;
    this.features = features;
  }

  /** Signs in, finds or creates the spreadsheet, and loads the ledger. This is the whole of getting started. */
  async connect(): Promise<ConnectOutcome> {
    if (this.access.connecting !== null) return this.access.connecting;
    const work = this.connectOnce();
    this.access.connecting = work;
    try {
      return await work;
    } finally {
      if (this.access.connecting === work) this.access.connecting = null;
    }
  }

  private async connectOnce(): Promise<ConnectOutcome> {
    const generation = this.core.generation;
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    const ensured = await ensureWorkbook(this.core.deps.rest, signed.token, this.core.deps.workbookIdentity);
    if (generation !== this.core.generation) return { status: "superseded" };
    if (ensured.status !== "ready") return { status: "call-failed", failure: ensured.failure };
    const outcome = await this.load(ensured.workbook, signed.token, ensured.created, generation);
    if (ensured.created && outcome.status === "connected") this.folder.placeNew(ensured.workbook, signed.token);
    return outcome;
  }

  /** Confirms the saved copy against the spreadsheet. A failed or odd answer never replaces the copy. */
  async refresh(): Promise<ConnectOutcome> {
    if (this.core.current.workbook === null) return this.connect();
    const generation = this.core.generation;
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (generation !== this.core.generation) return { status: "superseded" };
    return this.load(this.core.current.workbook, signed.token, false, generation);
  }

  /**
   * `moving` says why this is another workbook of the same account: it took the place of the one held now, or the person
   * chose it. A chosen one that cannot be read changes nothing on this device.
   */
  async load(
    workbook: Workbook,
    accessToken: string,
    created: boolean,
    generation: number,
    moving: "replaced" | "chosen" | null = null,
  ): Promise<ConnectOutcome> {
    const sequence = ++this.syncSequence;
    const read = await readDirect(this.core.deps.rest, accessToken, workbook.id, true);
    if (generation !== this.core.generation || sequence !== this.syncSequence) return { status: "superseded" };
    if (read.status === "workbook-unavailable" || read.status === "refused") {
      // A restore on any device closes the old sheet and leaves word of the one that took its place.
      const identity = this.core.deps.workbookIdentity ?? DEFAULT_IDENTITY;
      const next = await replacementOf(this.core.deps.rest, accessToken, identity, workbook.id);
      if (generation !== this.core.generation || sequence !== this.syncSequence) return { status: "superseded" };
      if (next !== null) return this.load(next, accessToken, false, generation, "replaced");
    }
    // Without an answer about the new sheet, this device keeps what it has and asks again later.
    if (moving !== null && read.status === "call-failed") return { status: "call-failed", failure: read.failure };
    if (moving === "chosen" && read.status !== "ok")
      return { status: "needs-attention", sheet: "damaged", message: NEEDS.damaged };
    if (this.core.current.workbook !== null && this.core.current.workbook.id !== workbook.id) {
      // A newly selected account/workbook cannot inherit the previous feature's private cache.
      this.verifying = null;
      this.core.deps.cache.clear();
      if (moving === "replaced") this.features.expenses.moveTo(workbook.id);
      else this.features.expenses.forget();
      this.core.set({
        mode: "online",
        ledger: EMPTY_LEDGER,
        workbook,
        syncedAt: null,
        sheet: "unchecked",
        trailingRows: 0,
      });
    }
    const copy = this.core.current.ledger;
    const attention = (sheet: Exclude<SheetStatus, "unchecked" | "ok">): ConnectOutcome => {
      // The device copy is left exactly as it was, so it can still be shown and, with consent, restored.
      this.core.set({
        ...this.core.current,
        mode: this.core.current.mode === "signed-out" ? "signed-out" : "online",
        connection: "connected",
        workbook,
        sheet,
      });
      return { status: "needs-attention", sheet, message: NEEDS[sheet] };
    };
    switch (read.status) {
      case "call-failed":
        this.core.set({
          ...this.core.current,
          connection: read.failure === "unauthorised" ? this.access.unrenewedConnection() : "offline",
        });
        return { status: "call-failed", failure: read.failure };
      case "workbook-unavailable":
        return attention("missing");
      case "damaged":
        return attention("damaged");
      case "update-required":
        return attention("update-required");
      case "refused":
        return attention("not-a-ledger");
      case "ok":
        break;
    }
    // A history emptied by removing its statements still carries a revision; a wiped records tab has none.
    if (read.state.revision === "" && copy.snapshots.length > 0) return attention("emptied");
    const changed = read.state.revision !== copy.revision;
    // Only reuse an identical copy after checking the authoritative rows. A revision alone cannot validate a device copy.
    const ledger = !changed && canonicalJson(copy) === canonicalJson(read.state) ? copy : read.state;
    const units = this.unitsOf(read.sources);
    this.access.keep(workbook, ledger, units);
    this.core.set({
      mode: "online",
      connection: "connected",
      ledger,
      ...(units === undefined ? {} : { units }),
      workbook,
      syncedAt: this.core.deps.now(),
      sheet: "ok",
      trailingRows: read.ignoredTrailingRows,
      recoveryTarget: read.recoveryTarget ?? null,
      takenBack: read.takenBack ?? null,
    });
    if (this.tidy.tidied !== workbook.id) {
      this.tidy.tidied = workbook.id;
      this.core.later(tidyLedgerTab(this.core.deps.rest, accessToken, workbook.id));
    }
    this.core.later(
      this.tidy.scheduleOrganization(
        workbook,
        accessToken,
        ledger,
        generation,
        read.sourceDates?.map(statementTabTitle),
      ),
    );
    if (this.tidy.pendingView !== null && !this.tidy.organizationPending) this.tidy.queueViews(workbook, ledger, []);
    this.archive.saw(workbook, read.sources);
    this.backups.saw(workbook);
    this.sheets.saw(workbook);
    this.prices.saw(workbook, read.sources);
    this.refreshFeatures();
    return {
      status: "connected",
      created,
      statements: read.state.snapshots.length,
      changed,
    };
  }

  /** The units on the retained statements (FD-034); none when the statements could not be read. */
  private unitsOf(sources: readonly SourceRecord[] | undefined): readonly StatementUnits[] | undefined {
    return sources === undefined ? undefined : statementUnits(sources, this.core.deps.interpret);
  }

  /** Has the expense and checkpoint sessions read the workbook again, in the background. */
  refreshFeatures(): void {
    this.core.later(
      Promise.all([this.features.expenses.refresh("background"), this.features.checkpoints.refresh("background")]),
    );
  }

  /** A bounded read using existing access. Background work never opens OAuth or creates a workbook. */
  refreshIfNeeded(): Promise<void> {
    if (this.freshness !== null) return this.freshness;
    if (
      this.core.current.workbook === null ||
      this.core.deps.now() - this.access.lastAutoCheck < AUTO_CHECK_MINIMUM_MILLISECONDS
    )
      return Promise.resolve();
    // Google's window is open: the renewal in progress will bring its own check.
    if (this.access.signingIn !== null) return Promise.resolve();
    const token = this.access.validToken();
    if (token === null) {
      this.access.dropToken();
      const connection = this.access.unrenewedConnection();
      if (this.core.current.connection !== connection) this.core.set({ ...this.core.current, connection });
      return Promise.resolve();
    }
    this.access.lastAutoCheck = this.core.deps.now();
    const generation = this.core.generation;
    const workbook = this.core.current.workbook;
    const work = this.load(workbook, token, false, generation)
      .then(() => undefined)
      .catch(() => {
        if (generation === this.core.generation) this.core.set({ ...this.core.current, connection: "offline" });
      });
    this.freshness = work;
    void work.finally(() => {
      if (this.freshness === work) this.freshness = null;
    });
    return work;
  }

  /**
   * Proves the saved ledger can be rebuilt: every month that has a stored bank
   * statement is replayed with today's rules and compared with the saved figures.
   * It reads only; it never changes the sheet or the saved copy.
   */
  verifyHistory(): Promise<VerifyOutcome> {
    if (this.verifying !== null) return this.verifying;
    const work = this.verifyHistoryOnce();
    this.verifying = work;
    const clear = (): void => {
      if (this.verifying === work) this.verifying = null;
    };
    void work.then(clear, clear);
    return work;
  }

  private async verifyHistoryOnce(): Promise<VerifyOutcome> {
    const generation = this.core.generation;
    const { workbook } = this.core.current;
    if (workbook === null) return { status: "failed", message: "There is no Google Sheet to check yet." };
    const currentContext = (): boolean =>
      generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (!currentContext())
      return {
        status: "failed",
        message:
          "The Google account changed before this check. Nothing was changed. Check again with the account you use now.",
      };
    const all = await readAllDirect(this.core.deps.rest, signed.token, workbook.id, true);
    if (!currentContext())
      return {
        status: "failed",
        message:
          "The Google account changed during this check, so its result was not used. Nothing was changed. Check again with the account you use now.",
      };
    switch (all.status) {
      case "damaged":
        return { status: "needs-attention", message: `${all.message} Nothing was changed.` };
      case "update-required":
        return { status: "needs-attention", message: all.message };
      case "unavailable":
        return all.failure === "missing" || all.failure === "not-a-ledger"
          ? { status: "needs-attention", message: NEEDS[all.failure === "missing" ? "missing" : "not-a-ledger"] }
          : { status: "failed", message: "Google could not be reached, so nothing was checked." };
      case "ok": {
        const dense = hasDenseHistory(all.state);
        return {
          status: "checked",
          report: verifyRebuild(all.state, all.sources, this.core.deps.interpret, dense ? "valuation-date" : "monthly"),
          ...(dense ? { dense: true } : {}),
        };
      }
    }
  }

  async readBack(
    workbook: Workbook,
    accessToken: string,
    mirror: readonly { readonly date: IsoDate; readonly sheet: RawSheet }[] = [],
  ): Promise<RecordResult> {
    const generation = this.core.generation;
    const sequence = ++this.syncSequence;
    if (this.core.current.workbook?.id !== workbook.id) return { status: "saved-not-reloaded" };
    const read = await readDirect(this.core.deps.rest, accessToken, workbook.id, true);
    if (generation !== this.core.generation || sequence !== this.syncSequence) return { status: "saved-not-reloaded" };
    if (read.status !== "ok") return { status: "saved-not-reloaded" };
    const units = this.unitsOf(read.sources);
    this.access.keep(workbook, read.state, units);
    this.core.set({
      mode: "online",
      connection: "connected",
      ledger: read.state,
      ...(units === undefined ? {} : { units }),
      workbook,
      syncedAt: this.core.deps.now(),
      sheet: "ok",
      trailingRows: read.ignoredTrailingRows,
      recoveryTarget: read.recoveryTarget ?? null,
      takenBack: read.takenBack ?? null,
    });
    this.refreshFeatures();
    // The readable tab is a convenience; its failure never affects the saved records.
    this.tidy.queueViews(workbook, read.state, mirror);
    this.archive.saw(workbook, read.sources);
    this.backups.saw(workbook);
    this.prices.saw(workbook, read.sources);
    return { status: "recorded", ledger: read.state };
  }
}
