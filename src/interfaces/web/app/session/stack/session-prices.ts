import {
  type PriceBook,
  type PriceProblem,
  type PriceUse,
  looksLikeKey,
} from "../../../../../applications/prices/price-model";
import {
  type PriceRequest,
  describedBook,
  fundCoverage,
  priceRequests,
  rateRequest,
} from "../../../../../applications/prices/price-plan";
import { type PricedFund, pricedFunds } from "../../../../../applications/prices/stated-prices";
import type { SourceRecord } from "../../../../../applications/import/statement-source";
import type { AddKeyOutcome, Workbook } from "../../../../../applications/session/session-model";
import { ANSWER_DELAYS, askForPrices } from "../../../../../adapters/google/prices/price-answers";
import {
  type PriceFile,
  type PriceFileResult,
  ensurePriceFile,
  findPriceFile,
  removeKey,
  writeBook,
  writeKey,
  writeUse,
} from "../../../../../adapters/google/prices/price-file";
import { canonicalJson } from "../../../../../core/integrity/canonical-json";
import { daysToArrive, mergedPrices, type PriceSeries } from "../../../../../core/prices/fund-prices";
import { DAY_MILLISECONDS, type IsoDate, fromDayNumber } from "../../../../../core/values/iso-date";
import type { SessionAccess } from "./session-access";
import type { SessionCore } from "./session-core";
import type { SessionFolder } from "./session-folder";
import { WRITE_MINIMUM_MILLISECONDS } from "./session-policy";

/** A visit that stays open looks again this often. */
const LOOK_AGAIN = 3_600_000;
/** How many of a fund's latest arrivals are kept, enough to see its habit. */
const ARRIVALS_KEPT = 10;

type Failure = Extract<PriceFileResult<unknown>, { ok: false }>["failure"];
const problemOf = (failure: Failure): PriceProblem => (failure === "changed" ? "changed" : "unreachable");

interface Run {
  readonly workbook: Workbook;
  readonly generation: number;
  readonly token: string;
  readonly today: IsoDate;
}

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
      this.core.later(this.keepUp());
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

  /** `heard` is given the good answer as soon as it is known; what is returned later is the answer in every other case. */
  private async tryKey(key: string, heard: (outcome: AddKeyOutcome) => void): Promise<AddKeyOutcome> {
    const { workbook } = this.core.current;
    const { generation } = this.core;
    const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (workbook === null || !this.isCurrent(workbook, generation)) return { status: "superseded" };
    const run: Run = { workbook, generation, token: signed.token, today: this.today() };
    const { rest } = this.core.deps;
    if (this.core.current.folder === undefined) await this.folder.check();
    const { folder } = this.core.current;
    const place = folder?.status === "inside" ? folder.folder.id : undefined;
    const file = await ensurePriceFile(rest, run.token, this.folder.identity, place, run.today);
    if (!file.ok) return { status: "failed", problem: problemOf(file.failure) };
    const written = await writeKey(rest, run.token, file.value, key);
    if (!this.isCurrent(workbook, generation)) return { status: "superseded" };
    if (!written.ok) return { status: "failed", problem: "unreachable" };
    const problem = await this.collect(run, { ...file.value, hasKey: true }, () => {
      heard({ status: "on" });
    });
    return problem === null || problem === "limit" ? { status: "on" } : { status: "failed", problem };
  }

  /** Takes the key out of the file. The prices stay. False when Google did not confirm it. */
  removeKey(): Promise<boolean> {
    return this.alone(async () => {
      const { workbook } = this.core.current;
      const { generation } = this.core;
      const signed = await this.access.accessToken(WRITE_MINIMUM_MILLISECONDS);
      if (workbook === null || !signed.ok || !this.isCurrent(workbook, generation)) return false;
      const { rest } = this.core.deps;
      const file = await findPriceFile(rest, signed.token, this.folder.identity, this.today());
      if (!file.ok) return false;
      if (file.value !== null && !(await removeKey(rest, signed.token, file.value)).ok) return false;
      if (!this.isCurrent(workbook, generation)) return false;
      this.off(file.value);
      return true;
    });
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

  private isCurrent(workbook: Workbook, generation: number): boolean {
    return generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
  }

  /** The price service counts its days in universal time, so its requests are counted the same way. */
  private today(): IsoDate {
    const today = fromDayNumber(Math.floor(this.core.deps.now() / DAY_MILLISECONDS));
    if (today === null) throw new Error("The device date is outside the supported range.");
    return today;
  }

  private off(file: PriceFile | null): void {
    const kept = file !== null && Object.values(file.book.prices).some((series) => series.length > 0);
    this.core.set({ ...this.core.current, prices: { status: "off", kept } });
  }

  private tell(
    funds: readonly PricedFund[],
    book: PriceBook,
    problem: PriceProblem | null,
    filling?: { readonly done: number; readonly total: number },
  ): void {
    this.core.set({
      ...this.core.current,
      prices: {
        status: "on",
        funds: fundCoverage(funds, book),
        ...(problem === null ? {} : { problem }),
        ...(filling === undefined ? {} : { filling }),
      },
    });
  }

  /** The automatic part: it uses access it already has and never opens Google's window. */
  private keepUp(): Promise<void> {
    return this.alone(async () => {
      const { workbook, sheet } = this.core.current;
      const { generation } = this.core;
      const token = this.access.validToken();
      if (workbook === null || sheet !== "ok" || token === null) return;
      this.lookAfter = {
        workbookId: workbook.id,
        time: this.core.deps.now() + LOOK_AGAIN,
      };
      const run: Run = { workbook, generation, token, today: this.today() };
      const file = await findPriceFile(this.core.deps.rest, token, this.folder.identity, run.today);
      if (!this.isCurrent(workbook, generation)) return;
      if (file.ok && file.value?.hasKey === true) {
        await this.collect(run, file.value);
        return;
      }
      if (file.ok) this.off(file.value);
      else if (this.core.current.prices?.status === "on" || file.failure === "changed")
        this.core.set({
          ...this.core.current,
          prices: {
            ...(this.core.current.prices?.status === "on" ? this.core.current.prices : { status: "on", funds: [] }),
            problem: problemOf(file.failure),
          },
        });
    });
  }

  /**
   * Asks for what is missing, one fund at a time, and saves each answer before the next question, so a run that is cut
   * short loses nothing. `heard` is told of the first prices. Null when all went well.
   */
  private async collect(run: Run, opened: PriceFile, heard?: () => void): Promise<PriceProblem | null> {
    const { rest, interpret, wait, priceDelays = ANSWER_DELAYS } = this.core.deps;
    const { token, today } = run;
    const saved = this.saved?.workbookId === run.workbook.id ? this.saved.sources : [];
    const funds = pricedFunds(this.core.current.ledger, saved, interpret);
    const { requests, waiting } = priceRequests(funds, opened.book, opened.use, today);
    const rate = rateRequest(funds, opened.book, today);
    const first = requests.some(({ code }) => (opened.book.prices[code] ?? []).length === 0);
    let file = opened;
    let use: PriceUse = {
      day: today,
      count: opened.use.day === today ? opened.use.count : 0,
    };
    let done = 0;
    const quiet: PriceRequest[] = [];
    const say = (problem: PriceProblem | null, going: boolean): void => {
      if (!this.isCurrent(run.workbook, run.generation)) return;
      this.tell(funds, file.book, problem, first && going ? { done, total: requests.length } : undefined);
    };
    const stop = (problem: PriceProblem | null): PriceProblem | null => {
      say(problem, false);
      return problem;
    };
    const save = async (book: PriceBook): Promise<Failure | null> => {
      const next = describedBook(book, funds);
      if (canonicalJson(next) === canonicalJson(file.book)) return null;
      const written = await writeBook(rest, token, file, next, today);
      if (!written.ok) return written.failure;
      file = { ...written.value, hasKey: true };
      return null;
    };

    say(null, true);
    for (const request of rate === null ? requests : [...requests, rate]) {
      if (!this.isCurrent(run.workbook, run.generation)) return null;
      const counted = request !== rate;
      if (counted) {
        use = { ...use, count: use.count + 1 };
        if (!(await writeUse(rest, token, file, use)).ok) return stop("unreachable");
      }
      const answer = await askForPrices(rest, token, file, request, {
        delays: priceDelays,
        wait: wait ?? ((milliseconds) => new Promise((later) => setTimeout(later, milliseconds))),
      });
      if (answer.status === "failed") return stop("unreachable");
      if (answer.status === "silent") {
        if (counted) quiet.push(request);
        // Two funds without a word, and none with one: the key or the service, not the funds.
        if (counted && done === 0 && quiet.length === 2) return stop("silent");
        continue;
      }
      const failure = await save(withAnswer(file.book, request, answer.series, today));
      if (failure !== null) return stop(problemOf(failure));
      if (!counted) continue;
      done++;
      heard?.();
      say(null, true);
    }
    if (quiet.length > 0 && done === 0) return stop("silent");
    // The others had an answer, so these funds have no prices there today. They are not asked for again until tomorrow.
    const failure = await save(quiet.reduce((book, request) => withAnswer(book, request, [], today), file.book));
    return stop(failure === null ? (waiting > 0 ? "limit" : null) : problemOf(failure));
  }
}

/** The book with one answer laid over what was saved of that fund. */
function withAnswer(book: PriceBook, request: PriceRequest, fresh: PriceSeries, today: IsoDate): PriceBook {
  const { code, name, from } = request;
  const saved = book.prices[code] ?? [];
  const known = book.entries.find((entry) => entry.code === code) ?? {
    code,
    name,
    currency: null,
    held: true,
    since: null,
    asked: null,
    corrected: 0,
    arrivals: [],
    refusal: null,
  };
  const { series, corrected } = mergedPrices(saved, fresh);
  const days = daysToArrive(saved, fresh, known.asked, today);
  const entry = {
    ...known,
    since: known.since === null || from < known.since ? from : known.since,
    asked: today,
    corrected: known.corrected + corrected,
    arrivals: days === null ? known.arrivals : [...known.arrivals, days].slice(-ARRIVALS_KEPT),
  };
  const others = book.entries.some((one) => one.code === code)
    ? book.entries.map((one) => (one.code === code ? entry : one))
    : [...book.entries, entry];
  return { entries: others, prices: { ...book.prices, [code]: series } };
}
