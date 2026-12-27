import type { BackupOutcome } from "../../../../../applications/session/backup-model";
import type { ArchiveOutcome, BankTabsOutcome, Workbook } from "../../../../../applications/session/session-model";
import { removeBankTabs } from "../../../../../adapters/google/workbook/bank-tabs";
import type { SessionAccess } from "./session-access";
import type { SessionArchive } from "./session-archive";
import type { SessionCore } from "./session-core";
import type { SessionTidy } from "./session-tidy";

/** Takes the old bank tabs out of the portfolio spreadsheet. It runs only after the person ticked it, never by itself. */
export class SessionBankTabs {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly tidy: SessionTidy;
  private readonly archive: SessionArchive;

  constructor(core: SessionCore, access: SessionAccess, tidy: SessionTidy, archive: SessionArchive) {
    this.core = core;
    this.access = access;
    this.tidy = tidy;
    this.archive = archive;
  }

  /** Nothing goes before the archive is complete and a checked backup holds the records as they are. */
  async remove(
    workbook: Workbook,
    generation: number,
    ready: { readonly archive: ArchiveOutcome; readonly backup: BackupOutcome },
  ): Promise<BankTabsOutcome> {
    const current = (): boolean =>
      generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
    if (!current()) return { status: "superseded" };
    if (ready.archive.status !== "kept") return { status: "waiting", for: "archive" };
    if (ready.backup.status !== "kept") return { status: "waiting", for: "backup" };
    return this.tidy.viewTurns.run(async () => {
      const token = this.access.validToken();
      if (!current()) return { status: "superseded" };
      if (token === null) return { status: "failed", failure: "unauthorised", removed: 0 };
      const complete = await this.archive.complete(workbook, token);
      if (!current()) return { status: "superseded" };
      if (complete === null) return { status: "waiting", for: "archive" };
      const { archive, pages } = complete;
      const outcome = await removeBankTabs(this.core.deps.rest, token, workbook.id, archive, pages, current);
      if (!current()) return { status: "superseded" };
      const before = this.core.current.bankTabs ?? 0;
      const left =
        outcome.status === "removed"
          ? outcome.kept.length
          : outcome.status === "failed"
            ? before - outcome.removed
            : before;
      this.core.set({ ...this.core.current, bankTabs: left });
      return outcome;
    });
  }
}
