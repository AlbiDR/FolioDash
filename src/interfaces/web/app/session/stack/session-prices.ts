import { looksLikeKey } from "../../../../../applications/prices/price-model";
import type { SourceRecord } from "../../../../../applications/import/statement-source";
import type { AddKeyOutcome, Workbook } from "../../../../../applications/session/session-model";
import { DAY_MILLISECONDS, type IsoDate, fromDayNumber } from "../../../../../core/values/iso-date";
import type { PriceRun, PriceWork } from "./price-work";
import type { SessionAccess } from "./session-access";
import type { SessionCore } from "./session-core";
import type { SessionFolder } from "./session-folder";
import { WRITE_MINIMUM_MILLISECONDS } from "./session-policy";

/** A visit that stays open looks again this often. */
const LOOK_AGAIN = 3_600_000;

/**
 * The published prices between the bank statements, in a file of their own. Every opening asks for what is missing. The
 * person's own spreadsheet is never written, and no other part of the session waits for this one or fails with it.
 */
export class SessionPrices {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly folder: SessionFolder;
  /** The statements of the last good read, of one workbook. */
  private saved: {
    readonly workbookId: string;
    readonly sources: readonly SourceRecord[];
  } | null = null;
  private lookAfter: {
    readonly workbookId: string;
    readonly time: number;
  } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(core: SessionCore, access: SessionAccess, folder: SessionFolder) {
    this.core = core;
    this.access = access;
    this.folder = folder;
  }

  /** Every good read of the record comes by here. What is missing is asked for after a quiet moment. */
  saw(workbook: Workbook, sources: readonly SourceRecord[] | undefined): void {
    if (sources === undefined) return;
    this.saved = { workbookId: workbook.id, sources };
    if (this.lookAfter?.workbookId === workbook.id && this.core.deps.now() < this.lookAfter.time) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      // Work that could not begin is tried again at the next good read; nothing on screen waits for it.
      this.core.later(this.keepUp().catch(() => undefined));
    }, this.core.deps.quietMilliseconds ?? 1500);
  }

  /** Resolves when nothing waits to be collected. */
  async idle(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      await this.keepUp();
    }
    await this.turn;
  }

  /** Looks now, with access it already has: the person opened Your data, or asked to try again. */
  look(): Promise<void> {
    return this.keepUp();
  }

  /**
   * Keeps the person's key in the prices file, made when there is none, and tries it at once. It answers with the first
   * prices, or with the reason there are none, and goes on collecting behind it.
   */
  addKey(typed: string): Promise<AddKeyOutcome> {
    const key = typed.trim();
    if (!looksLikeKey(key)) return Promise.resolve({ status: "not-a-key" });
    return new Promise((answer) => {
      const work = this.alone(() => this.tryKey(key, answer)).then(answer, () => {
        answer({ status: "failed", problem: "unreachable" });
      });
      this.core.later(work);
    });
  }

  /** Takes the key away and keeps the prices. False when Google did not confirm it. */
  removeKey(): Promise<boolean> {
    return this.alone(async () => {
      const signed = await this.signedRun();
      return signed.run !== null && (await this.work()).removeKey(signed.run);
    });
  }

  private async tryKey(key: string, heard: (outcome: AddKeyOutcome) => void): Promise<AddKeyOutcome> {
    const signed = await this.signedRun();
    if (signed.run === null)
      return signed.reason === null ? { status: "superseded" } : { status: "sign-in-failed", reason: signed.reason };
    return (await this.work()).tryKey(signed.run, key, heard);
  }

  /** A new account or a forgotten device leaves nothing of the last one behind. */
  forget(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.saved = null;
    this.lookAfter = null;
  }

  private alone<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private async work(): Promise<PriceWork> {
    const { PriceWork: Work } = await import("./price-work");
    return new Work(this.core, this.folder);
  }

  /** For something the person asked for: it may open Google's window. */
  private async signedRun() {
    const { workbook } = this.core.current;
    const { generation } = this.core;
    const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
    if (!signed.ok) return { run: null, reason: signed.reason };
    if (workbook === null || generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id)
      return { run: null, reason: null };
    return { run: this.run(workbook, signed.token) };
  }

  private run(workbook: Workbook, token: string): PriceRun {
    const sources = this.saved?.workbookId === workbook.id ? this.saved.sources : [];
    return { workbook, generation: this.core.generation, token, today: this.today(), hour: this.hour(), sources };
  }

  /** The price service counts its days in universal time, so its requests are counted the same way. */
  private today(): IsoDate {
    const today = fromDayNumber(Math.floor(this.core.deps.now() / DAY_MILLISECONDS));
    if (today === null) throw new Error("The device date is outside the supported range.");
    return today;
  }

  private hour(): number {
    return new Date(this.core.deps.now()).getUTCHours();
  }

  /** The automatic part: it uses access it already has and never opens Google's window. */
  private keepUp(): Promise<void> {
    return this.alone(async () => {
      const { workbook, sheet } = this.core.current;
      const token = this.access.validToken();
      if (workbook === null || sheet !== "ok" || token === null) return;
      this.lookAfter = { workbookId: workbook.id, time: this.core.deps.now() + LOOK_AGAIN };
      const run = this.run(workbook, token);
      await (await this.work()).keepUp(run);
    });
  }
}
