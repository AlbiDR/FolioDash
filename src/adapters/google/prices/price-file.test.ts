import { describe, expect, it } from "vitest";
import { DOLLAR_RATE, type PriceBook, type PriceEntry } from "../../../applications/prices/price-model";
import type { PriceRequest } from "../../../applications/prices/price-plan";
import type { IsoDate } from "../../../core/values/iso-date";
import { FakeGoogle } from "../synthetic/fake-google";
import type { FakeImport } from "../synthetic/fake-google-model";
import { askForAllowance, askForPrices, priceFormula } from "./price-answers";
import { type PriceFile, ensurePriceFile, findPriceFile, removeKey, writeBook, writeKey, writeUse } from "./price-file";

const IDENTITY = { title: "FolioDash", propertyKey: "foliodash" };
const day = (text: string): IsoDate => text as IsoDate;
const TODAY = day("2026-12-16");
const [ISIN, OTHER] = ["US0378331005", "AU0000XVGZA3"];
const KEY = "synthetic-key-1234";
const PACE = { delays: [0, 0, 0], wait: () => Promise.resolve() };
const request: PriceRequest = {
  code: ISIN,
  name: "Synthetic Fund",
  from: day("2026-12-01"),
  until: null,
};

const entry = (code: string, rest: Partial<PriceEntry> = {}): PriceEntry => ({
  code,
  name: `Synthetic ${code}`,
  currency: "EUR",
  held: true,
  since: day("2025-12-16"),
  asked: TODAY,
  corrected: 0,
  arrivals: [],
  refusal: null,
  ...rest,
});
const BOOK: PriceBook = {
  entries: [
    entry(ISIN, { arrivals: [1, 4], corrected: 2 }),
    entry(OTHER, { held: false, refusal: "differs", currency: "USD" }),
    entry(DOLLAR_RATE, { currency: null }),
  ],
  prices: {
    [ISIN]: [
      { date: day("2026-12-14"), price: "12.41" },
      { date: day("2026-12-15"), price: "12.5" },
    ],
    [OTHER]: [{ date: day("2026-12-14"), price: "101.123" }],
    [DOLLAR_RATE]: [{ date: day("2026-12-15"), price: "1.0831" }],
  },
};

async function opened(google = new FakeGoogle()): Promise<{ google: FakeGoogle; file: PriceFile }> {
  const made = await ensurePriceFile(google.client, google.token, IDENTITY, "folder-of-tests", TODAY);
  if (!made.ok) throw new Error(`setup failed: ${made.failure}`);
  return { google, file: made.value };
}
const found = (google: FakeGoogle) => findPriceFile(google.client, google.token, IDENTITY, TODAY);

describe("the prices file", () => {
  it("does not exist until it is made, then is found again with its three tabs and one of them hidden", async () => {
    const google = new FakeGoogle();
    expect(await found(google)).toEqual({ ok: true, value: null });
    const { file } = await opened(google);
    expect(google.files.get(file.id)).toMatchObject({
      name: "FolioDash market prices",
      parents: ["folder-of-tests"],
    });
    expect([...(google.workbooks.get(file.id)?.keys() ?? [])]).toEqual(["Prices", "Funds", "Work"]);
    expect(await found(google)).toEqual({ ok: true, value: file });
    expect(file).toMatchObject({
      hasKey: false,
      use: { day: TODAY, count: 0 },
      book: { entries: [] },
    });
  });
  it("is finished when its making was cut short", async () => {
    const google = new FakeGoogle();
    google.faults.push({ match: /:batchUpdate$/u, network: true });
    expect(await ensurePriceFile(google.client, google.token, IDENTITY, undefined, TODAY)).toMatchObject({ ok: false });
    expect(await found(google)).toMatchObject({
      ok: true,
      value: { hasKey: false },
    });
    expect(google.files.size).toBe(1);
  });
  it("gives back exactly what was written, and writing it again changes nothing", async () => {
    const { google, file } = await opened();
    const written = await writeBook(google.client, google.token, file, BOOK, TODAY);
    expect(written).toMatchObject({ ok: true, value: { book: BOOK } });
    const before = JSON.stringify(google.tab(file.id, "Prices")?.rows);
    await writeBook(google.client, google.token, file, BOOK, TODAY);
    expect(JSON.stringify(google.tab(file.id, "Prices")?.rows)).toBe(before);
  });
  it("is found when the person renamed a tab", async () => {
    const { google, file } = await opened();
    const tabs = google.workbooks.get(file.id);
    const prices = tabs?.get("Prices");
    tabs?.delete("Prices");
    if (prices !== undefined) tabs?.set("My prices", prices);
    expect(await found(google)).toMatchObject({
      ok: true,
      value: { titles: { prices: "My prices" } },
    });
  });
  it.each<[string, (google: FakeGoogle, id: string) => unknown]>([
    ["a word where a price belongs", (google, id) => google.tab(id, "Prices")?.rows[2]?.splice(1, 1, "about 12")],
    ["a column of its own", (google, id) => google.tab(id, "Prices")?.rows[2]?.push("", 7)],
    ["a day out of order", (google, id) => google.tab(id, "Prices")?.rows.push([46000, 1])],
    ["another code", (google, id) => google.tab(id, "Funds")?.rows[1]?.splice(1, 1, "NOT-A-FUND")],
    ["another heading", (google, id) => google.tab(id, "Funds")?.rows[0]?.splice(0, 1, "My funds")],
    ["a tab taken away", (google, id) => google.workbooks.get(id)?.delete("Work")],
  ])("is left alone when it holds %s", async (_, change) => {
    const { google, file } = await opened();
    await writeBook(google.client, google.token, file, BOOK, TODAY);
    change(google, file.id);
    const batches = google.batches.length;
    expect(await found(google)).toEqual({ ok: false, failure: "changed" });
    expect(google.batches.length).toBe(batches);
  });
  it("keeps a key it never reads back, counts requests, and forgets the key but not the prices", async () => {
    const { google, file } = await opened();
    await writeBook(google.client, google.token, file, BOOK, TODAY);
    await writeKey(google.client, google.token, file, KEY);
    await writeUse(google.client, google.token, file, { day: TODAY, count: 3, hour: 9 });
    const open = await found(google);
    expect(open).toMatchObject({
      ok: true,
      value: { hasKey: true, use: { day: TODAY, count: 3, hour: 9 }, book: BOOK },
    });
    expect(JSON.stringify(open)).not.toContain(KEY);
    await removeKey(google.client, google.token, file);
    expect(JSON.stringify(google.tab(file.id, "Work")?.rows)).not.toContain(KEY);
    expect(await found(google)).toMatchObject({
      ok: true,
      value: { hasKey: false, use: { count: 3 }, book: BOOK },
    });
  });
});

describe("asking for prices", () => {
  const TABLE: FakeImport = [
    ["Date", "Open", "High", "Low", "Close", "Adjusted_close", "Volume"],
    [46004, 1, 1, 1, 12.41, 12.41, 0],
    ["2025-12-16", 1, 1, 1, 12.5, 12.5, 0],
  ];
  async function ask(answer: FakeImport | null, change?: (google: FakeGoogle, file: PriceFile) => void) {
    const { google, file } = await opened();
    await writeKey(google.client, google.token, file, KEY);
    const seen: { formula: string; key: unknown }[] = [];
    google.imports = (formula, key) => {
      seen.push({ formula, key });
      return answer ?? { error: "Loading data..." };
    };
    change?.(google, file);
    const result = await askForPrices(google.client, google.token, file, request, PACE);
    return {
      google,
      file,
      result,
      seen,
      left: google.tab(file.id, "Work")?.rows[5]?.[0] ?? "",
    };
  }

  it("reads the days and closing prices, and leaves no formula behind", async () => {
    const { result, seen, left } = await ask(TABLE);
    expect(result).toEqual({
      status: "prices",
      series: [
        { date: "2025-12-13", price: "12.41" },
        { date: "2025-12-16", price: "12.5" },
      ],
    });
    expect(seen[0]?.key).toBe(KEY);
    expect(seen[0]?.formula).not.toContain(KEY);
    expect(left).toBe("");
  });
  it.each<[string, FakeImport | null]>([
    ["a refused key or a quiet service", { error: "Could not fetch url" }],
    ["an answer that never comes", null],
    ["words in place of a table", [["Value"]]],
    [
      "the same day twice",
      [
        ["Date", "Close"],
        ["2026-12-14", 1],
        ["2026-12-14", 1],
      ],
    ],
  ])("is silent after %s, and leaves no formula behind", async (_, answer) => {
    const { result, left } = await ask(answer);
    expect(result).toEqual({ status: "silent" });
    expect(left).toBe("");
  });
  it("takes no answer to the question of another device", async () => {
    const { result } = await ask(TABLE, (google, file) => {
      const send = google.client;
      Object.assign(google, {
        client: (sent: Parameters<typeof send>[0]) => {
          const work = google.tab(file.id, "Work");
          if (sent.method === "GET" && work?.rows[5]?.[0] !== undefined) work.rows[5][0] = `=${OTHER}`;
          return send(sent);
        },
      });
    });
    expect(result).toEqual({ status: "silent" });
  });
  it.each([
    ["writing the question", /^PUT /u],
    ["reading the answer", /^GET \/v4\/spreadsheets\/[^/]+$/u],
    ["clearing the question", /:clear$/u],
  ])("says that Google failed when %s fails", async (_, match) => {
    const { result } = await ask(TABLE, (google) => google.faults.push({ match, status: 503 }));
    expect(result).toEqual({ status: "failed", failure: "unavailable" });
  });
  it("names the fund, the days and the cell of the key, and asks the central bank without a key", () => {
    expect(priceFormula({ ...request, until: day("2026-12-10") })).toBe(
      `=IMPORTDATA("https://eodhd.com/api/eod/${ISIN}.EUFUND?from=2026-12-01&to=2026-12-10&fmt=csv&api_token="&$B$1, ",", "en_US")`,
    );
    const rate = priceFormula({ ...request, code: DOLLAR_RATE });
    expect(rate).toContain("ecb.europa.eu");
    expect(rate).not.toContain("$B$1");
  });
  it.each([
    [[["20"]], 20],
    [[[100_000]], 100_000],
    [[["none"]], null],
    [null, null],
  ])("learns what the key allows from %j, or nothing, and leaves no formula behind", async (answer, allowance) => {
    const { google, file } = await opened();
    await writeKey(google.client, google.token, file, KEY);
    const formulas: string[] = [];
    google.imports = (formula) => {
      formulas.push(formula);
      return answer ?? { error: "Could not fetch url" };
    };
    expect(await askForAllowance(google.client, google.token, file, PACE)).toBe(allowance);
    // Only the number is taken out of an answer that also has the account's name and address.
    expect(formulas[0]).toMatch(/^=REGEXEXTRACT\(.*"dailyRateLimit\\W\+\(\\d\+\)"\)$/u);
    expect(formulas[0]).not.toContain(KEY);
    expect(google.tab(file.id, "Work")?.rows[5]?.[0] ?? "").toBe("");
  });

  it("reads the central bank's own columns", async () => {
    const { google, file } = await opened();
    google.imports = () => [
      ["KEY", "TIME_PERIOD", "OBS_VALUE"],
      ["EXR", "2026-12-14", 1.0831],
    ];
    expect(await askForPrices(google.client, google.token, file, { ...request, code: DOLLAR_RATE }, PACE)).toEqual({
      status: "prices",
      series: [{ date: "2026-12-14", price: "1.0831" }],
    });
  });
});
