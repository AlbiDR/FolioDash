import type { ArchiveOutcome, Workbook } from "../../../../../applications/session/session-model";
import type { SourceRecord } from "../../../../../applications/import/statement-source";
import { parseStoredSheet } from "../../../../../core/statements/raw-sheet";
import { statementTab, statementTabTitle } from "../../../../../adapters/google/direct-ledger";
import { ORGANIZATION_VERSION } from "../../../../../adapters/google/sheets-layout";
import { type RestFailure, wroteNothing } from "../../../../../adapters/google/rest";
import {
  type ArchivePage,
  type StatementArchive,
  ensureArchive,
  findArchive,
  writeArchivePages,
} from "../../../../../adapters/google/workbook/statement-archive";
import type { SessionAccess } from "./session-access";
import type { SessionCore } from "./session-core";
import type { SessionFolder } from "./session-folder";

/** The look of a page is part of its mark, so a new look renews the pages once. */
const markOf = (source: SourceRecord): string => `${ORGANIZATION_VERSION}:${source.commandId}`;

/**
 * The statement archive: a second spreadsheet in the FolioDash folder with a readable page for each bank statement. It is
 * made when the person organizes their data, or by itself for a portfolio that began in this visit, and from then on every
 * save adds its page. Nothing reads it back into the app, so a failure here never affects a record: the statement counts as
 * waiting and is tried again after the next save or check.
 */
export class SessionArchive {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly folder: SessionFolder;
  /** The statements of the last good read of the record, and the archive as last seen, both of one workbook. */
  private saved: { readonly workbookId: string; readonly sources: readonly SourceRecord[] } | null = null;
  private archive: { readonly workbookId: string; readonly found: StatementArchive | null } | null = null;
  /** A workbook seen without any saved month in this visit: its archive is part of getting started. */
  private startedEmpty: string | null = null;
  /** The person organized, and the folder has to be chosen before the archive can be made. */
  private wanted = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(core: SessionCore, access: SessionAccess, folder: SessionFolder) {
    this.core = core;
    this.access = access;
    this.folder = folder;
  }

  /** Every good read of the record brings its statements here, and what is missing follows after a quiet moment. */
  saw(workbook: Workbook, sources: readonly SourceRecord[] | undefined): void {
    if (sources === undefined) return;
    const readable = sources.filter((source) => parseStoredSheet(source.sheet) !== null);
    this.saved = { workbookId: workbook.id, sources: readable };
    if (this.core.current.ledger.snapshots.length === 0) this.startedEmpty = workbook.id;
    this.tell();
    if (this.archive?.workbookId === workbook.id && this.archive.found !== null && this.missing().length === 0) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.core.later(this.keepUp());
    }, this.core.deps.quietMilliseconds ?? 1500);
  }

  /** Resolves when no page waits to be written by itself. */
  async idle(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      await this.keepUp();
    }
    await this.turn;
  }

  /** Part of organizing: makes the archive if there is none, looks at it afresh and adds every page it lacks. */
  async build(workbook: Workbook, generation: number): Promise<ArchiveOutcome> {
    const { folder } = this.core.current;
    if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
    if (folder?.status !== "inside") {
      this.wanted = true;
      return { status: "superseded" };
    }
    this.wanted = false;
    return this.inTurn(async () => {
      if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
      if (this.statements().length === 0) return { status: "nothing" };
      const token = this.access.validToken();
      if (token === null) return { status: "failed", failure: "unauthorised" };
      const made = await ensureArchive(this.core.deps.rest, token, this.folder.identity, folder.folder.id);
      if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
      if (made.status === "failed")
        return made.uncertain ? { status: "unknown" } : { status: "failed", failure: made.failure };
      this.found(workbook, made.archive);
      return this.addMissing(workbook, generation, token);
    });
  }

  /** The folder was just chosen: an organization that had to stop for that choice goes on. */
  folderChosen(workbook: Workbook, generation: number): void {
    if (this.wanted) this.core.later(this.build(workbook, generation));
  }

  /** Whether there is an archive, looked for once with access there already is. Null when Google gave no answer. */
  async exists(workbook: Workbook, token: string): Promise<boolean | null> {
    if (this.archive?.workbookId !== workbook.id) {
      const { generation } = this.core;
      const seen = await findArchive(this.core.deps.rest, token, this.folder.identity);
      if (!seen.ok || !this.isCurrent(workbook, generation)) return null;
      this.found(workbook, seen.value);
    }
    return this.known() !== null;
  }

  /** The archive read afresh with the page of every statement, or null while it lacks one of them. */
  async complete(
    workbook: Workbook,
    token: string,
  ): Promise<{ readonly archive: StatementArchive; readonly pages: readonly ArchivePage[] } | null> {
    const { generation } = this.core;
    const seen = await findArchive(this.core.deps.rest, token, this.folder.identity);
    if (!seen.ok || !this.isCurrent(workbook, generation)) return null;
    this.found(workbook, seen.value);
    return seen.value === null || this.missing().length > 0
      ? null
      : { archive: seen.value, pages: this.pagesOf(this.statements()) };
  }

  /** A new account or a forgotten device leaves nothing of the last one behind. */
  forget(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.saved = null;
    this.archive = null;
    this.startedEmpty = null;
    this.wanted = false;
  }

  private isCurrent(workbook: Workbook, generation: number): boolean {
    return generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private statements(): readonly SourceRecord[] {
    return this.saved !== null && this.saved.workbookId === this.core.current.workbook?.id ? this.saved.sources : [];
  }

  private known(): StatementArchive | null {
    return this.archive !== null && this.archive.workbookId === this.core.current.workbook?.id
      ? this.archive.found
      : null;
  }

  private missing(): readonly SourceRecord[] {
    const pages = this.known()?.pages;
    return this.statements().filter((source) => pages?.get(statementTabTitle(source.date))?.mark !== markOf(source));
  }

  private pagesOf(sources: readonly SourceRecord[]): readonly ArchivePage[] {
    return sources.flatMap((source): ArchivePage[] => {
      const sheet = parseStoredSheet(source.sheet);
      return sheet === null
        ? []
        : [{ ...statementTab({ date: source.date, sheet }, this.core.deps.present), mark: markOf(source) }];
    });
  }

  private found(workbook: Workbook, archive: StatementArchive | null): void {
    this.archive = { workbookId: workbook.id, found: archive };
    this.tell();
  }

  /** What Your data says of the archive. Nothing is said until it was looked for. */
  private tell(): void {
    if (this.archive === null || this.archive.workbookId !== this.core.current.workbook?.id) return;
    const statements = this.statements().length;
    const known = this.known();
    this.core.set({
      ...this.core.current,
      archive:
        known === null
          ? { status: "none", statements }
          : { status: "ready", url: known.url, statements, waiting: this.missing().length },
    });
  }

  /** The automatic part: it uses access it already has, never opens Google's window and never tells of a failure as an error. */
  private keepUp(): Promise<void> {
    return this.inTurn(async () => {
      const { workbook, sheet } = this.core.current;
      const { generation } = this.core;
      const token = this.access.validToken();
      if (workbook === null || sheet !== "ok" || token === null) return;
      if (this.known() === null) {
        const seen = await findArchive(this.core.deps.rest, token, this.folder.identity);
        if (!seen.ok || !this.isCurrent(workbook, generation)) return;
        this.found(workbook, seen.value);
      }
      if (this.known() === null) {
        if (this.startedEmpty !== workbook.id || this.statements().length === 0) return;
        await this.folder.check();
        const { folder } = this.core.current;
        if (folder?.status !== "inside" || !this.isCurrent(workbook, generation)) return;
        const made = await ensureArchive(this.core.deps.rest, token, this.folder.identity, folder.folder.id);
        if (made.status === "failed" || !this.isCurrent(workbook, generation)) return;
        this.found(workbook, made.archive);
      }
      await this.addMissing(workbook, generation, token);
    });
  }

  private async addMissing(workbook: Workbook, generation: number, token: string): Promise<ArchiveOutcome> {
    const archive = this.known();
    if (archive === null) return { status: "superseded" };
    const pages = this.pagesOf(this.missing());
    const written = await writeArchivePages(this.core.deps.rest, token, archive, pages, {
      alive: () => this.isCurrent(workbook, generation),
      done: (group) => {
        const held = this.known();
        if (held === null || !this.isCurrent(workbook, generation)) return;
        const kept = new Map(held.pages);
        for (const { title, mark } of group) kept.set(title, { title: kept.get(title)?.title ?? title, mark });
        this.found(workbook, { ...held, pages: kept });
      },
    });
    if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
    if (written.ok) return { status: "kept", statements: this.statements().length, added: pages.length };
    // Looked at afresh next time: the archive may be gone, or hold a group whose answer was lost.
    this.archive = null;
    return this.told(written.failure);
  }

  private told(failure: RestFailure): ArchiveOutcome {
    return wroteNothing(failure) ? { status: "failed", failure } : { status: "unknown" };
  }
}
