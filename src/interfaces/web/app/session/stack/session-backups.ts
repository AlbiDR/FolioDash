import {
  type BackupOutcome,
  type BackupProblem,
  type BackupSettings,
  type BackupPlace,
  backupDue,
  surplusBackups,
} from "../../../../../applications/session/backup-model";
import type { Workbook } from "../../../../../applications/session/session-model";
import {
  type BackupShelf,
  ensureShelf,
  makeBackup,
  problemOf,
  readShelf,
  trashFile,
  writeBackupSettings,
} from "../../../../../adapters/google/workbook/backups";
import { deviceToday } from "../local-date";
import type { SessionAccess } from "./session-access";
import type { SessionCore, SessionFeatures } from "./session-core";
import type { SessionFolder } from "./session-folder";

/** A visit that stays open looks again this often, so a request a minute does not become three. */
const LOOK_AGAIN = 3_600_000;

/**
 * The backups: whole copies of the spreadsheet in a Backups folder inside the FolioDash folder. One is made when the sheet
 * was read and its turn has come, and one before a change that is hard to undo. A portfolio that is not in the folder yet
 * has none until the person organizes their data.
 */
export class SessionBackups {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly folder: SessionFolder;
  private readonly features: SessionFeatures;
  /** The shelf as last seen; `undefined` before anybody looked, `null` when there is none. */
  private shelf: BackupShelf | null | undefined;
  private problem: BackupProblem | null = null;
  private lookAfter: { readonly workbookId: string; readonly time: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(core: SessionCore, access: SessionAccess, folder: SessionFolder, features: SessionFeatures) {
    this.core = core;
    this.access = access;
    this.folder = folder;
    this.features = features;
  }

  /** Every good read of the record comes by here. A backup that is due follows after a quiet moment. */
  saw(workbook: Workbook): void {
    if (this.nothingToKeep()) return;
    if (this.lookAfter?.workbookId === workbook.id && this.core.deps.now() < this.lookAfter.time) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.core.later(this.keepUp());
    }, this.core.deps.quietMilliseconds ?? 1500);
  }

  /** Resolves when no backup waits to be made by itself. */
  async idle(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      await this.keepUp();
    }
    await this.turn;
  }

  /** Looks what backups there are, with access it already has, also when the sheet itself cannot be used. */
  look(): Promise<void> {
    return this.alone(async () => {
      const token = this.access.validToken();
      if (token !== null) await this.read(token);
    });
  }

  /** The person asked for one, or organized their data: the place is made when there is none. */
  now(workbook: Workbook, generation: number): Promise<BackupOutcome> {
    return this.alone(async () => {
      const token = this.access.validToken();
      if (!this.isCurrent(workbook, generation) || this.nothingToKeep()) return { status: "superseded" };
      if (token === null) return this.failed("refused");
      const shelf = await this.place(token, workbook, generation);
      if (shelf === null) return { status: "superseded" };
      if (typeof shelf === "string") return this.failed(shelf);
      return this.make(token, workbook, generation, shelf, "regular");
    });
  }

  /**
   * Before a change that is hard to undo. Null means that the change may go on: a backup holds everything there is now, or
   * this portfolio has no place for backups yet.
   */
  before(workbook: Workbook, token: string, generation: number): Promise<BackupProblem | null> {
    if (this.shelf === null) return Promise.resolve(null);
    return this.alone(async () => {
      const problem = await this.read(token);
      if (problem !== null) return problem;
      if (this.shelf == null) return null;
      const made = await this.make(token, workbook, generation, this.shelf, "before");
      return made.status === "failed" ? made.problem : null;
    });
  }

  async choose(settings: BackupSettings): Promise<boolean> {
    return this.alone(async () => {
      const token = this.access.validToken();
      const { generation } = this.core;
      if (token === null || this.shelf == null) return false;
      const written = await writeBackupSettings(this.core.deps.rest, token, this.shelf.folderId, settings);
      if (!written.ok || generation !== this.core.generation) return false;
      this.shelf = { ...this.shelf, settings };
      this.lookAfter = null;
      this.tell();
      return true;
    });
  }

  /** The shelf for a restore, read afresh. */
  async fresh(token: string): Promise<BackupShelf | BackupProblem> {
    return (await this.read(token)) ?? this.shelf ?? "refused";
  }

  /** Runs one piece of work on the backups at a time. */
  alone<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work);
    this.turn = next.catch(() => undefined);
    return next;
  }

  /** A new account or a forgotten device leaves nothing of the last one behind. */
  forget(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.shelf = undefined;
    this.problem = null;
    this.lookAfter = null;
  }

  private isCurrent(workbook: Workbook, generation: number): boolean {
    return generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
  }

  private nothingToKeep(): boolean {
    return this.core.current.ledger.snapshots.length === 0 && this.features.expenses.state.commands.length === 0;
  }

  private failed(problem: BackupProblem): BackupOutcome {
    this.problem = problem;
    this.tell();
    return { status: "failed", problem };
  }

  /** What Your data says of the backups. Nothing is said until they were looked for. */
  private tell(): void {
    if (this.shelf === undefined || this.core.current.workbook === null) return;
    const backups: BackupPlace =
      this.shelf === null
        ? { status: "none" }
        : {
            status: "kept",
            settings: this.shelf.settings,
            backups: this.shelf.backups,
            ...(this.problem === null ? {} : { problem: this.problem }),
          };
    this.core.set({ ...this.core.current, backups });
  }

  private async read(token: string): Promise<BackupProblem | null> {
    const { generation } = this.core;
    const seen = await readShelf(this.core.deps.rest, token, this.folder.identity, this.core.deps.now());
    if (generation !== this.core.generation) return "unconfirmed";
    if (!seen.ok) return problemOf(seen.failure);
    this.shelf = seen.value;
    this.tell();
    return null;
  }

  /** The place for backups, made when the sheet is in the FolioDash folder. Null when it is not, or is no longer current. */
  private async place(
    token: string,
    workbook: Workbook,
    generation: number,
  ): Promise<BackupShelf | BackupProblem | null> {
    const problem = await this.read(token);
    if (problem !== null) return problem;
    if (this.shelf != null) return this.shelf;
    if (this.core.current.folder?.status !== "inside") await this.folder.check();
    const { folder } = this.core.current;
    if (folder?.status !== "inside" || !this.isCurrent(workbook, generation)) return null;
    const { rest, now } = this.core.deps;
    const made = await ensureShelf(rest, token, this.folder.identity, folder.folder.id, now());
    if (!this.isCurrent(workbook, generation)) return null;
    if (!made.ok) return problemOf(made.failure);
    this.shelf = made.value;
    this.tell();
    return made.value;
  }

  /** The automatic part: it uses access it already has and never opens Google's window. */
  private keepUp(): Promise<void> {
    return this.alone(async () => {
      const { workbook, sheet } = this.core.current;
      const { generation } = this.core;
      const token = this.access.validToken();
      if (workbook === null || sheet !== "ok" || token === null || this.nothingToKeep()) return;
      const now = this.core.deps.now();
      this.lookAfter = { workbookId: workbook.id, time: now + LOOK_AGAIN };
      const shelf = await this.place(token, workbook, generation);
      if (shelf === null || typeof shelf === "string") return;
      if (backupDue(shelf.settings, shelf.backups, now)) await this.make(token, workbook, generation, shelf, "regular");
    });
  }

  private async make(
    token: string,
    workbook: Workbook,
    generation: number,
    shelf: BackupShelf,
    kind: "regular" | "before",
  ): Promise<BackupOutcome> {
    const { rest, newId } = this.core.deps;
    const now = this.core.deps.now();
    const made = await makeBackup(rest, token, this.folder.identity, workbook.id, shelf, {
      kind,
      run: newId(),
      day: deviceToday(now),
      now,
    });
    if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
    if (made.status === "failed") return this.failed(made.problem);
    this.problem = null;
    this.shelf = made.shelf;
    // Older ones go only now, when a newer one has passed. One that cannot be removed is tried again after the next.
    if (made.status === "made") {
      const past = [
        ...surplusBackups(made.shelf.settings, made.shelf.backups).map(({ id }) => id),
        ...shelf.unfinished,
      ];
      const gone = new Set<string>();
      for (const id of past) if ((await trashFile(rest, token, id)).ok) gone.add(id);
      if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
      this.shelf = {
        ...made.shelf,
        backups: made.shelf.backups.filter(({ id }) => !gone.has(id)),
        unfinished: shelf.unfinished.filter((id) => !gone.has(id)),
      };
    }
    this.tell();
    return { status: "kept", made: made.status === "made" };
  }
}
