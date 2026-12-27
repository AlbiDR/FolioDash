import type { FolderOutcome } from "../../../../../applications/session/session-model";
import type { Workbook } from "../../../../../applications/session/session-model";
import { APP_PROPERTY_KEY, WORKBOOK_TITLE } from "../../../../../adapters/google/sheets-layout";
import {
  type FolderIdentity,
  type PlaceResult,
  placeWorkbook,
  readFolderPlace,
} from "../../../../../adapters/google/workbook/drive-folder";
import { tagWorkbook } from "../../../../../adapters/google/google-workbook";
import type { SessionAccess } from "./session-access";
import type { SessionCore } from "./session-core";
import { WRITE_MINIMUM_MILLISECONDS } from "./session-policy";

/**
 * The FolioDash folder in the person's Drive. A spreadsheet made a moment ago is put in it; one that already existed is
 * moved only when the person presses Organize your data. Nothing else in the app depends on the folder, so a failure here never affects a record.
 */
export class SessionFolder {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private checking: Promise<void> | null = null;
  private placing: Promise<FolderOutcome> | null = null;

  constructor(core: SessionCore, access: SessionAccess) {
    this.core = core;
    this.access = access;
  }

  /** Which files in Drive are this app's own. */
  get identity(): FolderIdentity {
    const own = this.core.deps.workbookIdentity;
    return { title: own?.title ?? WORKBOOK_TITLE, propertyKey: own?.propertyKey ?? APP_PROPERTY_KEY };
  }

  private isCurrent(workbook: Workbook, generation: number): boolean {
    return generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
  }

  /** Looks where the spreadsheet is, with access it already has. When Google does not answer, nothing is said. */
  check(): Promise<void> {
    if (this.checking !== null) return this.checking;
    const work = (async () => {
      // A move under way answers the question itself when it succeeds, and only then is there nothing to look for.
      const outcome = await this.placing?.catch(() => null);
      if (outcome?.status === "placed") return;
      const { workbook, sheet } = this.core.current;
      const { generation } = this.core;
      const token = this.access.validToken();
      if (workbook === null || sheet !== "ok" || token === null) return;
      const place = await readFolderPlace(this.core.deps.rest, token, workbook.id, this.identity);
      if (place.ok && this.placing === null && this.isCurrent(workbook, generation))
        this.core.set({ ...this.core.current, folder: place.value });
    })();
    this.checking = work;
    void work.finally(() => {
      if (this.checking === work) this.checking = null;
    });
    return work;
  }

  /**
   * After an organization the person asked for. It uses the access that organization had and never opens Google's window,
   * because their press may be minutes old by now.
   */
  placeOrganized(workbook: Workbook, generation: number): Promise<FolderOutcome> {
    if (!this.isCurrent(workbook, generation)) return Promise.resolve({ status: "superseded" });
    const token = this.access.validToken();
    if (token === null) return Promise.resolve({ status: "failed", failure: "unauthorised" });
    return this.once(async () => {
      // Best effort: the sheet is still found by its name without the tag.
      await tagWorkbook(this.core.deps.rest, token, workbook.id, this.core.deps.workbookIdentity);
      if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
      return this.put(workbook, token, generation);
    });
  }

  /** The person asked: makes the folder if there is none and moves the spreadsheet into it. */
  place(chosen?: string): Promise<FolderOutcome> {
    return this.once(async () => {
      const { workbook } = this.core.current;
      if (workbook === null) return { status: "superseded" };
      const { generation } = this.core;
      const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
      if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
      if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
      return this.put(workbook, signed.token, generation, chosen);
    });
  }

  /** A spreadsheet the app made a moment ago goes into the folder at once. If that fails, Organize your data does it. */
  placeNew(workbook: Workbook, token: string): void {
    const { generation } = this.core;
    this.core.later(this.once(() => this.put(workbook, token, generation)));
  }

  /** A new account or a forgotten device waits for nothing that belonged to the last one. */
  forget(): void {
    this.checking = null;
    this.placing = null;
  }

  private once(action: () => Promise<FolderOutcome>): Promise<FolderOutcome> {
    if (this.placing !== null) return this.placing;
    const work = action();
    this.placing = work;
    const clear = (): void => {
      if (this.placing === work) this.placing = null;
    };
    void work.then(clear, clear);
    return work;
  }

  private async put(workbook: Workbook, token: string, generation: number, chosen?: string): Promise<FolderOutcome> {
    const result = await placeWorkbook(this.core.deps.rest, token, workbook.id, this.identity, chosen);
    if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
    return this.settle(result);
  }

  private settle(result: PlaceResult): FolderOutcome {
    switch (result.status) {
      case "placed":
        this.core.set({ ...this.core.current, folder: { status: "inside", folder: result.folder } });
        return { status: "placed", moved: result.moved };
      case "several":
        this.core.set({ ...this.core.current, folder: { status: "several", folders: result.folders } });
        return { status: "several" };
      case "failed":
        return result.uncertain ? { status: "unknown" } : { status: "failed", failure: result.failure };
    }
  }
}
