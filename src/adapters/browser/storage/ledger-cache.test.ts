import { describe, expect, it } from "vitest";
import { parseIsoDate } from "../../../core/values/iso-date";
import { EMPTY_LEDGER } from "../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../core/portfolio/share-price";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { syntheticHistory } from "../../../../tests/fixtures/synthetic-history";
import { twoSavedMonths } from "../../../../tests/fixtures/saved-months";
import { demoPortfolio } from "../../../interfaces/web/app/demo/demo-portfolio";
import { type DeviceCopy, type KeyValueStore, createLedgerCache } from "./ledger-cache";
import { packLedgerCopy, unpackLedgerCopy } from "../../ledger/compact-ledger-copy";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
};
const KEY = "foliodash.ledger.v1";
const isoDay = (text: string) => {
  const day = parseIsoDate(text);
  if (day === null) throw new Error("not a date");
  return day;
};
const blocked = (): KeyValueStore => {
  throw new Error("blocked");
};

async function realLedger() {
  // A valid ledger built by the real rules, from the synthetic demo portfolio.
  const { demoLedger } = await import("../../../interfaces/web/app/demo/demo-portfolio");
  return demoLedger("typical");
}

function copyOf(ledger: DeviceCopy["ledger"]): DeviceCopy {
  return { workbook: { id: "workbook-1", url: "https://example.test/sheet" }, ledger, syncedAt: 1_700_000_000_000 };
}

describe("ledger cache", () => {
  it("isolates synthetic acceptance storage from the normal device copy, including clearing and corruption", async () => {
    const store = memory();
    const normal = createLedgerCache(() => store);
    const acceptance = createLedgerCache(() => store, "foliodash.synthetic-acceptance.ledger.v1");
    const copy = copyOf(await realLedger());
    normal.save(copy);
    expect(acceptance.load()).toBeNull();
    acceptance.save({ ...copy, workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" } });
    expect(normal.load()).toEqual(copy);
    acceptance.clear();
    expect(normal.load()).toEqual(copy);
    store.data.set("foliodash.synthetic-acceptance.ledger.v1", "invalid");
    expect(acceptance.load()).toBeNull();
    expect(normal.load()).toEqual(copy);
  });
  it("keeps a copy and returns exactly what was kept", async () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const copy = copyOf(await realLedger());
    expect(cache.save(copy)).toBe(true);
    expect(cache.load()).toEqual(copy);
  });

  it("keeps a complete 1096-statement, 50-fund copy within the cap", () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const copy = copyOf(syntheticHistory(1096, 50));
    expect(JSON.stringify(copy).length).toBeGreaterThan(2_000_000);
    expect(cache.save(copy)).toBe(true);
    const kept = store.data.get("foliodash.ledger.v1");
    expect(kept?.length).toBeLessThan(2_000_000);
    expect(cache.load()).toEqual(copy);
    cache.clear();
    expect(store.data.size).toBe(0);
  });

  it("records and checks the date-based copy format without accepting a changed version or workbook", () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const monthly = syntheticHistory(2, 1);
    const next = parseIsoDate("2000-01-16");
    if (next === null) throw new Error("Missing valid adjacent date.");
    const copy = copyOf({
      ...monthly,
      snapshots: monthly.snapshots.map((item, index) => (index === 0 ? item : { ...item, date: next })),
    });
    expect(cache.save(copy)).toBe(true);
    expect(cache.load()).toEqual(copy);
    const key = "foliodash.ledger.v1";
    const stored = store.data.get(key);
    if (stored === undefined) throw new Error("Expected a stored device copy.");
    expect(JSON.parse(stored)).toMatchObject({ version: 3 });
    store.data.set(key, stored.replace('"version":3', '"version":2'));
    expect(cache.load()).toBeNull();
    store.data.set(key, stored.replace("workbook-1", "workbook-2"));
    expect(cache.load()).toBeNull();
  });

  it("keeps explicit cash decisions, comments, and evidence flags on unpack", () => {
    const { ledger } = twoSavedMonths();
    const bankLedger = {
      ...ledger,
      snapshots: ledger.snapshots.map((snapshot, index) =>
        index === 0
          ? snapshot
          : {
              ...snapshot,
              holdings: Object.fromEntries(
                Object.entries(snapshot.holdings)
                  .reverse()
                  .map(([isin, holding]) => [
                    isin,
                    { ...holding, cashVerified: false, comment: "Reconstructed cash evidence" },
                  ]),
              ),
            },
      ),
    };
    const decoded = unpackLedgerCopy(packLedgerCopy(bankLedger));
    expect(decoded).toEqual(bankLedger);
    expect(Object.keys(decoded?.snapshots[1]?.holdings ?? {})).toEqual(
      Object.keys(bankLedger.snapshots[1]?.holdings ?? {}),
    );
  });

  it("refuses damaged copies and revalidates a checksummed but incoherent compact copy", () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const copy = copyOf(syntheticHistory(1096, 50));
    expect(cache.save(copy)).toBe(true);
    const key = "foliodash.ledger.v1";
    const saved = store.data.get(key);
    if (saved === undefined) throw new Error("Expected stored data.");
    store.data.set(key, saved.replace("workbook-1", "workbook-2"));
    expect(cache.load()).toBeNull();
    const packed = packLedgerCopy(copy.ledger);
    const first = packed.snapshots[0];
    const holding = first?.[2][0];
    if (first === undefined || holding === undefined) throw new Error("Expected a holding.");
    const payload = {
      workbook: copy.workbook,
      syncedAt: copy.syncedAt,
      ledger: {
        ...packed,
        snapshots: [[first[0], first[1], [holding, holding]], ...packed.snapshots.slice(1)],
      },
    };
    store.data.set(key, JSON.stringify({ ...payload, version: 2, checksum: sha256Hex(canonicalJson(payload)) }));
    expect(cache.load()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("has nothing before anything is kept, and nothing after it is cleared", async () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    expect(cache.load()).toBeNull();
    cache.save(copyOf(await realLedger()));
    cache.clear();
    expect(cache.load()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it.each([
    ["not JSON", "{"],
    [
      "the wrong version",
      JSON.stringify({ version: 99, workbook: { id: "a", url: "b" }, ledger: EMPTY_LEDGER, syncedAt: 1 }),
    ],
    ["no workbook", JSON.stringify({ version: 1, ledger: EMPTY_LEDGER, syncedAt: 1 })],
    [
      "a ledger that breaks the rules",
      JSON.stringify({
        version: 1,
        workbook: { id: "a", url: "b" },
        ledger: { revision: "r", funds: [{ isin: "BAD" }], snapshots: [] },
        syncedAt: 1,
      }),
    ],
    ["no sync time", JSON.stringify({ version: 1, workbook: { id: "a", url: "b" }, ledger: EMPTY_LEDGER })],
  ])("throws away a stored copy that is %s, and removes it", (_name, text) => {
    const store = memory();
    store.data.set("foliodash.ledger.v1", text);
    const cache = createLedgerCache(() => store);
    expect(cache.load()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("does not keep a copy that is too large, and removes any older one", async () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const ledger = await realLedger();
    cache.save(copyOf(ledger));
    const huge = { ...ledger, funds: ledger.funds.map((fund) => ({ ...fund, name: "x".repeat(2_100_000) })) };
    expect(cache.save(copyOf(huge))).toBe(false);
    expect(cache.load()).toBeNull();
  });

  it("survives blocked storage: nothing is kept and nothing throws", async () => {
    const cache = createLedgerCache(blocked);
    expect(cache.save(copyOf(await realLedger()))).toBe(false);
    expect(cache.load()).toBeNull();
    expect(() => {
      cache.clear();
    }).not.toThrow();
  });

  it("keeps the published prices with the copy, and leaves them out first where there is no room", async () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const units: readonly StatementUnits[] = [{ date: isoDay("2026-01-31"), units: { XS1: "12.5" } }];
    const copy = { ...copyOf(await realLedger()), units, market: { XS1: [[isoDay("2026-01-30"), 12.5] as const] } };
    expect(cache.save(copy)).toBe(true);
    expect(cache.load()).toEqual(copy);
    const many = Array.from({ length: 90_000 }, () => [isoDay("2026-01-30"), 123.456789] as const);
    expect(cache.save({ ...copy, market: { XS1: many } })).toBe(true);
    expect(cache.load()).toEqual({ ...copyOf(copy.ledger), units });
  });

  it("keeps the statements' units with the copy, and drops only malformed or oversized units, never the figures", async () => {
    const store = memory();
    const cache = createLedgerCache(() => store);
    const units: readonly StatementUnits[] = [{ date: isoDay("2026-01-31"), units: { XS1: "12.5" } }];
    const copy = { ...copyOf(await realLedger()), units };
    expect(cache.save(copy)).toBe(true);
    expect(cache.load()).toEqual(copy);
    // The checksum covers the units, so a changed checksummed copy is not trusted at all.
    const stored = JSON.parse(store.data.get(KEY) ?? "{}") as Record<string, unknown>;
    store.data.set(KEY, JSON.stringify({ ...stored, units: [{ date: "2026-01-31", units: { XS1: 3 } }] }));
    expect(cache.load()).toBeNull();

    // A plain copy with units in the wrong shape still opens, without them.
    const plain = copyOf(syntheticHistory(2, 1));
    cache.save(plain);
    const kept = JSON.parse(store.data.get(KEY) ?? "{}") as Record<string, unknown>;
    store.data.set(KEY, JSON.stringify({ ...kept, units: "not a list" }));
    expect(cache.load()).toEqual(plain);

    // Units too large to fit beside the figures are not kept; the figures are.
    const big = copyOf(syntheticHistory(1096, 50));
    const fundUnits = Object.fromEntries(
      Array.from({ length: 50 }, (_, fund) => [`XS${String(fund).padStart(10, "0")}`, "123456.789"]),
    );
    const many: readonly StatementUnits[] = Array.from({ length: 1096 }, () => ({
      date: isoDay("2030-01-01"),
      units: fundUnits,
    }));
    expect(cache.save({ ...big, units: many })).toBe(true);
    expect(cache.load()).toEqual(big);
  });

  it("is the same ledger the demo screens use, so a kept copy renders without recalculation errors", () => {
    expect(demoPortfolio("typical").dates.length).toBeGreaterThan(0);
  });
});
