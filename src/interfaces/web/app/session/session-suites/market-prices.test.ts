import { describe, expect, it } from "vitest";
import type { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import type { FakeImport } from "../../../../../adapters/google/synthetic/fake-google-model";
import type { RecordRequest } from "../../../../../applications/import/import-model";
import type { FundCoverage } from "../../../../../applications/prices/price-model";
import { DAY } from "../../../../../applications/session/backup-model";
import type { RawSheet } from "../../../../../core/statements/raw-sheet";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { OPENING, februarySheet, januarySheet } from "../../../../../../tests/fixtures/saved-months";
import { date, saved, world } from "../../../../../../tests/fixtures/session/session-test-support";
import { ISIN_A, ISIN_B } from "../../../../../../tests/fixtures/synthetic-fideuram-sheet";
import { createLedgerCache } from "../../../../../adapters/browser/storage/ledger-cache";
import type { OverviewModel } from "../../../features/overview/model/overview-model";
import { interpretStatement } from "../interpret-statement";
import { overviewFromLedger } from "../overview-from-ledger";
import type { Session } from "../session";

const KEY = "synthetic-key-1234";
const HEAD = ["Date", "Open", "High", "Low", "Close", "Adjusted_close", "Volume"];
type Prices = Readonly<Record<string, number>>;

function month(day: string, sheet: RawSheet, commands: RecordRequest["commands"]): RecordRequest {
  const read = interpretStatement(sheet);
  if (!read.ok) throw new Error("setup failed");
  return {
    date: date(day),
    statement: read.statement,
    commands,
    source: { sheetName: "S", sheet },
  };
}
const january = month("2026-01-31", januarySheet(), OPENING);
const february = month(
  "2026-02-28",
  februarySheet(),
  OPENING.map(({ isin }) => ({
    isin,
    action: "Keep",
    moneyIn: ZERO_CENTS,
    moneyOut: ZERO_CENTS,
    comment: "",
  })),
);

/** The price service, holding made-up prices: it knows one key and answers from the day it is asked for. */
class Service {
  readonly asked: string[] = [];
  down = false;
  key = KEY;
  /** What the key allows in a day, or null when the service does not say. */
  allowance: number | null = 20;
  looked = 0;
  readonly prices: Record<string, Prices> = {
    [ISIN_A]: {
      "2026-01-29": 12.48,
      "2026-01-30": 12.5,
      "2026-02-27": 13,
      "2026-03-02": 13.1,
      "2026-03-03": 13.2,
    },
    [ISIN_B]: {
      "2026-01-30": 40,
      "2026-02-27": 40,
      "2026-03-02": 40.5,
      "2026-03-03": 41,
    },
  };

  answer(formula: string, key: unknown): FakeImport {
    if (formula.includes("ecb.europa.eu"))
      return [
        ["TIME_PERIOD", "OBS_VALUE"],
        ["2026-03-03", 1.25],
      ];
    if (formula.includes("/api/user")) {
      this.looked++;
      return this.allowance === null ? { error: "Could not fetch url" } : [[String(this.allowance)]];
    }
    const [, code = "", from = ""] = /eod\/([^.]+)\.EUFUND\?from=([\d-]+)/u.exec(formula) ?? [];
    this.asked.push(code);
    const prices = this.prices[code];
    if (this.down || key !== this.key || prices === undefined) return { error: "Could not fetch url" };
    return [
      HEAD,
      ...Object.entries(prices).flatMap(([day, close]) => (day < from ? [] : [[day, 1, 1, 1, close, close, 0]])),
    ];
  }
}

const fileOf = (google: FakeGoogle) =>
  [...google.files.values()].find((file) => file.appProperties["foliodash"] === "prices-v1" && !file.trashed);
const pricesOf = (google: FakeGoogle) => google.tab(fileOf(google)?.id ?? "", "Prices")?.rows;
const workOf = (google: FakeGoogle) => google.tab(fileOf(google)?.id ?? "", "Work")?.rows;
const fundsOf = (session: Session): readonly FundCoverage[] => {
  const place = session.state.prices;
  return place?.status === "on" ? place.funds : [];
};
const states = (session: Session) => fundsOf(session).map(({ last, state }) => [last, state]);

/** Every figure with a past date, which only statements give. */
const past = ({ dates, labels, totals, months, headline, funds }: OverviewModel) => ({
  dates,
  labels,
  totals,
  months,
  headline,
  funds: funds.map(({ values, netInvested, actions, prices, plotted }) => ({
    values,
    netInvested,
    actions,
    prices,
    plotted,
  })),
});

/** A portfolio with two statements, on Wednesday 4 March 2026, and a price service beside it. */
async function portfolio() {
  const setup = world();
  setup.log.clock = Date.UTC(2026, 2, 4, 9);
  setup.google.now = () => setup.log.clock;
  const service = new Service();
  setup.google.imports = (formula, key) => service.answer(formula, key);
  const make = (): Session => setup.make({ priceDelays: [0], wait: () => Promise.resolve() });
  const session = make();
  await session.connect();
  await saved(session, january);
  await saved(session, february);
  await session.idle();
  const nextDay = async (days = 1): Promise<Session> => {
    setup.log.clock += days * DAY;
    const next = make();
    await next.connect();
    await next.idle();
    return next;
  };
  return { ...setup, make, service, session, nextDay };
}
async function turnedOn() {
  const setup = await portfolio();
  expect(await setup.session.addPriceKey(KEY)).toEqual({ status: "on" });
  await setup.session.idle();
  return setup;
}

describe("market prices in a session", () => {
  it("ask for nothing and make no file without a key", async () => {
    const { google, service, session } = await portfolio();
    expect(session.state.prices).toEqual({ status: "off", kept: false });
    expect(fileOf(google)).toBeUndefined();
    expect(service.asked).toEqual([]);
  });

  it("collect every held fund when the key is added, in a file of their own", async () => {
    const { google, service, session } = await turnedOn();
    expect(service.asked).toEqual([ISIN_A, ISIN_B]);
    expect(session.state.prices).not.toHaveProperty("problem");
    expect(session.state.prices).not.toHaveProperty("filling");
    expect(states(session)).toEqual([
      ["2026-03-03", "used"],
      ["2026-03-03", "used"],
    ]);
    expect(fileOf(google)?.parents).toEqual([google.folders().find(({ name }) => name === "FolioDash")?.id]);
    expect(workOf(google)?.[5]?.[0] ?? "").toBe("");
  });

  it("change nothing in the history, the person's spreadsheet or the statements", async () => {
    const { google, session } = await portfolio();
    const id = session.state.workbook?.id ?? "";
    const { ledger } = session.state;
    const sheet = JSON.stringify([...(google.workbooks.get(id) ?? [])]);
    await session.addPriceKey(KEY);
    await session.idle();
    expect(JSON.stringify([...(google.workbooks.get(id) ?? [])])).toBe(sheet);
    await session.refresh();
    expect(session.state.ledger).toEqual(ledger);
  });

  it("give the charts the days between the statements and after them, and give now its newest value", async () => {
    const { store, session } = await turnedOn();
    const { ledger, units, market } = session.state;
    expect(market?.[ISIN_A]?.at(-1)).toEqual(["2026-03-03", 13.2]);
    const figures = overviewFromLedger(ledger, "recorded", units, market);
    const plain = overviewFromLedger(ledger, "recorded", units);
    // The second fund is priced in dollars, and only the last day has a rate.
    const days = [
      { priced: 1, held: 2 },
      { priced: 2, held: 2 },
    ];
    expect(figures.marketValue?.stretches.at(-1)).toMatchObject({ end: null, days });
    expect(past(figures)).toEqual(past(plain));
    expect(plain.now).toMatchObject({ market: null, value: plain.totals.at(-1)?.value });
    expect(figures.now).toMatchObject({ market: { priced: 2, held: 2 }, value: 296_000 });
    // The device opens with them, before Google was asked anything.
    expect(createLedgerCache(() => store).load()?.market).toEqual(market);
  });

  it("leave the charts when they are turned off", async () => {
    const { store, session } = await turnedOn();
    await session.removePriceKey();
    expect(session.state.market).toEqual({});
    expect(createLedgerCache(() => store).load()?.market).toEqual({});
  });

  it("never show the key anywhere but in its own cell", async () => {
    const { google, store, session } = await turnedOn();
    expect(JSON.stringify(session.state)).not.toContain(KEY);
    expect(JSON.stringify([...store.data])).not.toContain(KEY);
    const places = [...google.workbooks].filter(([, tabs]) => JSON.stringify([...tabs]).includes(KEY));
    expect(places.map(([id]) => id)).toEqual([fileOf(google)?.id]);
  });

  it("are filled at the next opening, also after a long absence, and once a day only", async () => {
    const { google, service, nextDay } = await turnedOn();
    service.prices[ISIN_A] = {
      ...service.prices[ISIN_A],
      "2026-03-03": 13.25,
      "2026-04-14": 13.9,
    };
    service.asked.length = 0;
    const later = await nextDay(42);
    expect(service.asked).toEqual([ISIN_A, ISIN_B]);
    expect(fundsOf(later)[0]).toMatchObject({
      last: "2026-04-14",
      state: "used",
    });
    const rows = JSON.stringify(pricesOf(google));
    // The corrected price took the place of the first one, and the earliest is still there.
    expect(rows).toContain("13.25");
    expect(rows).not.toContain("13.2,");
    expect(rows).toContain("12.48");
    const again = await nextDay(0);
    expect(service.asked).toHaveLength(2);
    expect(fundsOf(again)).toEqual(fundsOf(later));
    expect(JSON.stringify(pricesOf(google))).toBe(rows);
  });

  it("are looked for again the same day while the newest one is missing", async () => {
    const { log, google, make, service, nextDay } = await turnedOn();
    const visit = async (hour: number): Promise<Session> => {
      log.clock = Date.UTC(2026, 2, 5, hour);
      const next = make();
      await next.connect();
      await next.idle();
      return next;
    };
    log.clock = Date.UTC(2026, 2, 4, 1);
    service.asked.length = 0;
    // In the night yesterday's price is not there yet, for either fund.
    await nextDay();
    expect(service.asked).toEqual([ISIN_A, ISIN_B]);
    service.prices[ISIN_A] = { ...service.prices[ISIN_A], "2026-03-04": 13.4 };
    await visit(3);
    expect(service.asked).toHaveLength(2);
    const day = await visit(14);
    expect(service.asked).toEqual([ISIN_A, ISIN_B, ISIN_A, ISIN_B]);
    expect(fundsOf(day).map(({ last }) => last)).toEqual(["2026-03-04", "2026-03-03"]);
    // The fund that has its price is done for the day.
    await visit(18);
    expect(service.asked.slice(4)).toEqual([ISIN_B]);
    expect(
      workOf(google)
        ?.slice(2, 5)
        .map((row) => row[1]),
    ).toEqual([expect.any(Number), 5, 18]);
  });

  it("refuse what is no key without asking anyone", async () => {
    const { google, session } = await portfolio();
    expect(await session.addPriceKey("my eodhd password")).toEqual({
      status: "not-a-key",
    });
    expect(fileOf(google)).toBeUndefined();
  });

  it("say that no price came for a wrong key or a service that is down, and work once it is right", async () => {
    const { service, session } = await portfolio();
    expect(await session.addPriceKey("another-key-9999")).toEqual({
      status: "failed",
      problem: "silent",
    });
    expect(session.state.prices).toMatchObject({
      status: "on",
      problem: "silent",
    });
    expect(await session.addPriceKey(KEY)).toEqual({ status: "on" });
    await session.idle();
    expect(session.state.prices).not.toHaveProperty("problem");
    expect(service.asked).toEqual([ISIN_A, ISIN_B, ISIN_A, ISIN_B]);
  });

  it("keep what they have while the service is down, and ask again the next time", async () => {
    const { google, service, nextDay } = await turnedOn();
    const rows = JSON.stringify(pricesOf(google));
    service.down = true;
    const quiet = await nextDay();
    expect(quiet.state.prices).toMatchObject({
      status: "on",
      problem: "silent",
    });
    expect(quiet.state.sheet).toBe("ok");
    expect(fundsOf(quiet).map(({ last }) => last)).toEqual(["2026-03-03", "2026-03-03"]);
    expect(JSON.stringify(pricesOf(google))).toBe(rows);
    service.down = false;
    service.asked.length = 0;
    await quiet.checkPrices();
    expect(service.asked).toEqual([ISIN_A, ISIN_B]);
    expect(quiet.state.prices).not.toHaveProperty("problem");
  });

  it("stop before the day's limit and go on the day after", async () => {
    const { google, service, session, nextDay } = await portfolio();
    await session.addPriceKey("another-key-9999");
    await session.idle();
    const work = workOf(google);
    if (work?.[3] === undefined) throw new Error("setup failed");
    work[3][1] = 17;
    service.asked.length = 0;
    await session.addPriceKey(KEY);
    await session.idle();
    expect(service.asked).toEqual([ISIN_A]);
    expect(session.state.prices).toMatchObject({
      status: "on",
      problem: "limit",
    });
    // The free look at the key's allowance is made only because the day was too short.
    expect(service.looked).toBe(1);
    const next = await nextDay();
    expect(service.asked).toContain(ISIN_B);
    expect(next.state.prices).not.toHaveProperty("problem");
  });

  it.each([
    [100_000, [ISIN_A, ISIN_B]],
    [null, [ISIN_A]],
  ])(
    "fit the key: with an allowance of %s a day that has one free request left asks for %s",
    async (allowance, asked) => {
      const { google, service, session } = await turnedOn();
      expect(service.looked).toBe(0);
      const work = workOf(google);
      if (work?.[3] === undefined) throw new Error("setup failed");
      work[3][1] = 17;
      const funds = google.tab(fileOf(google)?.id ?? "", "Funds")?.rows ?? [];
      for (const row of funds.slice(1)) row[8] = "";
      for (const prices of Object.values(service.prices)) delete (prices as Record<string, number>)["2026-03-03"];
      service.asked.length = 0;
      service.allowance = allowance;
      const rows = pricesOf(google) ?? [];
      rows.pop();
      await session.checkPrices();
      await session.idle();
      expect(service.asked).toEqual(asked);
      expect(service.looked).toBe(1);
    },
  );

  it("leave out only the fund whose prices are not the ones on its statements, or that has none", async () => {
    const { service, session } = await portfolio();
    service.prices[ISIN_B] = {
      "2026-01-30": 71.2,
      "2026-02-27": 72.9,
      "2026-03-03": 73,
    };
    await session.addPriceKey(KEY);
    await session.idle();
    expect(fundsOf(session).map(({ state }) => state)).toEqual(["used", "differs"]);

    const other = await portfolio();
    Reflect.deleteProperty(other.service.prices, ISIN_B);
    await other.session.addPriceKey(KEY);
    await other.session.idle();
    expect(fundsOf(other.session).map(({ state }) => state)).toEqual(["used", "missing"]);
    expect(other.session.state.prices).not.toHaveProperty("problem");
  });

  it("lose nothing when a run is cut short, and finish it the next time", async () => {
    const { google, service, session, nextDay } = await portfolio();
    const answer = google.imports;
    google.imports = (formula, key) => {
      if (formula.includes(ISIN_B)) google.faults.push({ match: /:clear$/u, network: true });
      return answer?.(formula, key) ?? { error: "" };
    };
    expect(await session.addPriceKey(KEY)).toEqual({ status: "on" });
    await session.idle();
    expect(session.state.prices).toMatchObject({ problem: "unreachable" });
    expect(states(session)).toEqual([
      ["2026-03-03", "used"],
      [null, "waiting"],
    ]);
    google.imports = answer;
    service.asked.length = 0;
    const next = await nextDay(0);
    expect(service.asked).toEqual([ISIN_B]);
    expect(states(next)[1]).toEqual(["2026-03-03", "used"]);
  });

  it("leave a file the person changed alone, and say so", async () => {
    const { google, service, nextDay } = await turnedOn();
    pricesOf(google)?.[2]?.splice(1, 1, "my own note");
    const rows = JSON.stringify(pricesOf(google));
    service.asked.length = 0;
    const next = await nextDay();
    expect(next.state.prices).toMatchObject({
      status: "on",
      problem: "changed",
    });
    expect(service.asked).toEqual([]);
    expect(JSON.stringify(pricesOf(google))).toBe(rows);
  });

  it("are off after the person deleted the file, and can be collected again", async () => {
    const { google, nextDay } = await turnedOn();
    const file = fileOf(google);
    if (file === undefined) throw new Error("setup failed");
    file.trashed = true;
    const next = await nextDay();
    expect(next.state.prices).toEqual({ status: "off", kept: false });
    expect(await next.addPriceKey(KEY)).toEqual({ status: "on" });
    await next.idle();
    expect(states(next)[0]).toEqual(["2026-03-03", "used"]);
  });

  it("stop when the key is taken away, and keep what was collected", async () => {
    const { google, service, session, nextDay } = await turnedOn();
    expect(await session.removePriceKey()).toBe(true);
    expect(session.state.prices).toEqual({ status: "off", kept: true });
    expect(JSON.stringify(workOf(google))).not.toContain(KEY);
    service.asked.length = 0;
    expect((await nextDay()).state.prices).toEqual({
      status: "off",
      kept: true,
    });
    expect(service.asked).toEqual([]);
  });

  it("say when Google did not take the key, or did not let it go", async () => {
    const { google, session } = await portfolio();
    google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 503 });
    expect(await session.addPriceKey(KEY)).toEqual({
      status: "failed",
      problem: "unreachable",
    });
    await session.addPriceKey(KEY);
    await session.idle();
    google.faults.push({ match: /^GET \/drive\/v3\/files$/u, status: 503 });
    expect(await session.removePriceKey()).toBe(false);
    expect(session.state.prices).toMatchObject({ status: "on" });
  });

  it("leave nothing behind on a forgotten device", async () => {
    const { session } = await turnedOn();
    session.forgetFromElsewhere();
    expect(session.state).not.toHaveProperty("prices");
    expect(await session.addPriceKey(KEY)).not.toEqual({ status: "on" });
  });
});
