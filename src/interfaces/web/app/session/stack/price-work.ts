import {
  type PriceBook,
  type PricePlace,
  type PriceProblem,
  type PriceUse,
} from "../../../../../applications/prices/price-model";
import {
  type PriceRequest,
  confirmedPrices,
  describedBook,
  fundCoverage,
  priceRequests,
  rateRequest,
} from "../../../../../applications/prices/price-plan";
import { type PricedFund, pricedFunds } from "../../../../../applications/prices/stated-prices";
import type { SourceRecord } from "../../../../../applications/import/statement-source";
import type { AddKeyOutcome, Workbook } from "../../../../../applications/session/session-model";
import {
  ANSWER_DELAYS,
  type AnswerPace,
  askForAllowance,
  askForPrices,
} from "../../../../../adapters/google/prices/price-answers";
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
import { type MarketPrices, NO_MARKET_PRICES } from "../../../../../core/prices/market-days";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { SessionCore } from "./session-core";
import type { SessionFolder } from "./session-folder";

/** How many of a fund's latest arrivals are kept, enough to see its habit. */
const ARRIVALS_KEPT = 10;

type Failure = Extract<PriceFileResult<unknown>, { ok: false }>["failure"];
const problemOf = (failure: Failure): PriceProblem => (failure === "changed" ? "changed" : "unreachable");

/** One piece of work: for which spreadsheet, with which access, on which day. */
export interface PriceRun {
  readonly workbook: Workbook;
  readonly generation: number;
  readonly token: string;
  readonly today: IsoDate;
  /** The hour of that day, in universal time. */
  readonly hour: number;
  /** The statements of the last good read of this workbook. */
  readonly sources: readonly SourceRecord[];
}

/**
 * The work on the file of published prices. It is a download of its own, asked for the first time there is work to do, so
 * nobody waits for it when the app opens. When it runs, and that only one piece runs at a time, is SessionPrices' part.
 */
export class PriceWork {
  private readonly core: SessionCore;
  private readonly folder: SessionFolder;

  constructor(core: SessionCore, folder: SessionFolder) {
    this.core = core;
    this.folder = folder;
  }

  /** `heard` is given the good answer as soon as it is known; what is returned later is the answer in every other case. */
  async tryKey(run: PriceRun, key: string, heard: (outcome: AddKeyOutcome) => void): Promise<AddKeyOutcome> {
    const { rest } = this.core.deps;
    if (this.core.current.folder === undefined) await this.folder.check();
    const { folder } = this.core.current;
    const place = folder?.status === "inside" ? folder.folder.id : undefined;
    const file = await ensurePriceFile(rest, run.token, this.folder.identity, place, run.today);
    if (!file.ok) return { status: "failed", problem: problemOf(file.failure) };
    const written = await writeKey(rest, run.token, file.value, key);
    if (!this.isCurrent(run)) return { status: "superseded" };
    if (!written.ok) return { status: "failed", problem: "unreachable" };
    const problem = await this.collect(run, { ...file.value, hasKey: true }, () => {
      heard({ status: "on" });
    });
    return problem === null || problem === "limit" ? { status: "on" } : { status: "failed", problem };
  }

  /** Takes the key out of the file. The prices stay. False when Google did not confirm it. */
  async removeKey(run: PriceRun): Promise<boolean> {
    const { rest } = this.core.deps;
    const file = await findPriceFile(rest, run.token, this.folder.identity, run.today);
    if (!file.ok) return false;
    if (file.value !== null && !(await removeKey(rest, run.token, file.value)).ok) return false;
    if (!this.isCurrent(run)) return false;
    this.off(file.value);
    return true;
  }

  /** Finds the file, and collects what is missing when it holds a key. */
  async keepUp(run: PriceRun): Promise<void> {
    const file = await findPriceFile(this.core.deps.rest, run.token, this.folder.identity, run.today);
    if (!this.isCurrent(run)) return;
    if (file.ok && file.value?.hasKey === true) {
      await this.collect(run, file.value);
      return;
    }
    const known = this.core.current.prices;
    if (file.ok) this.off(file.value);
    else if (known?.status === "on" || file.failure === "changed")
      this.core.set({
        ...this.core.current,
        prices: {
          ...(known?.status === "on" ? known : { status: "on", funds: [] }),
          problem: problemOf(file.failure),
        },
      });
  }

  private isCurrent({ workbook, generation }: PriceRun): boolean {
    return generation === this.core.generation && this.core.current.workbook?.id === workbook.id;
  }

  private off(file: PriceFile | null): void {
    const kept = file !== null && Object.values(file.book.prices).some((series) => series.length > 0);
    this.set({ status: "off", kept }, NO_MARKET_PRICES);
  }

  /**
   * What is known of the prices, and the ones the charts draw. Where those are the ones already there no chart is drawn
   * again. The device keeps them beside its copy of the record, so the charts open with them, also with no connection.
   */
  private set(prices: PricePlace, market: MarketPrices): void {
    const { current } = this.core;
    if (canonicalJson(current.market ?? NO_MARKET_PRICES) === canonicalJson(market)) {
      this.core.set({ ...current, prices });
      return;
    }
    this.core.set({ ...current, prices, market });
    const { workbook, ledger, syncedAt, units } = current;
    if (workbook === null || syncedAt === null) return;
    this.core.deps.cache.save({ workbook, ledger, syncedAt, ...(units === undefined ? {} : { units }), market });
  }

  private tell(
    funds: readonly PricedFund[],
    book: PriceBook,
    problem: PriceProblem | null,
    filling?: { readonly done: number; readonly total: number },
  ): void {
    this.set(
      {
        status: "on",
        funds: fundCoverage(funds, book),
        ...(problem === null ? {} : { problem }),
        ...(filling === undefined ? {} : { filling }),
      },
      confirmedPrices(funds, book),
    );
  }

  /**
   * Asks for what is missing, one fund at a time, and saves each answer before the next question, so a run that is cut
   * short loses nothing. `heard` is told of the first prices. Null when all went well.
   */
  private async collect(run: PriceRun, opened: PriceFile, heard?: () => void): Promise<PriceProblem | null> {
    const { rest, interpret, wait, priceDelays = ANSWER_DELAYS } = this.core.deps;
    const { token, today, hour } = run;
    const funds = pricedFunds(this.core.current.ledger, run.sources, interpret);
    const pace: AnswerPace = {
      delays: priceDelays,
      wait: wait ?? ((milliseconds) => new Promise((later) => setTimeout(later, milliseconds))),
    };
    let plan = priceRequests(funds, opened.book, opened.use, today, hour);
    if (plan.short) {
      // Only now does it matter whether the key is a free one. Without an answer it counts as free.
      const allowance = (await askForAllowance(rest, token, opened, pace)) ?? undefined;
      plan = priceRequests(funds, opened.book, opened.use, today, hour, allowance);
    }
    const { requests, waiting } = plan;
    const rate = rateRequest(funds, opened.book, today);
    const first = requests.some(({ code }) => (opened.book.prices[code] ?? []).length === 0);
    let file = opened;
    let use: PriceUse = {
      day: today,
      count: opened.use.day === today ? opened.use.count : 0,
      hour,
    };
    let done = 0;
    const quiet: PriceRequest[] = [];
    const say = (problem: PriceProblem | null, going: boolean): void => {
      if (!this.isCurrent(run)) return;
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
      if (!this.isCurrent(run)) return null;
      const counted = request !== rate;
      if (counted) {
        use = { ...use, count: use.count + 1 };
        if (!(await writeUse(rest, token, file, use)).ok) return stop("unreachable");
      }
      const answer = await askForPrices(rest, token, file, request, pace);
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
    // The others had an answer, so these funds have no prices there now. One that never had any waits until tomorrow.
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
