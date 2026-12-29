import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../../core/values/iso-date";
import type { ImportDraft } from "../../../applications/import/import-draft";
import { createMemoryStore } from "./durable-store";
import { createImportDraftStore, createTypedDraftStore } from "./import-draft-store";

const KEY = "foliodash.import-draft.v1";
const raw = { rows: [[undefined, { kind: "text" as const, text: "Synthetic" }]], date1904: false };
const DRAFT: ImportDraft = {
  entries: [
    {
      id: "0-0-0",
      fileName: "january.xlsx",
      date: "2026-01-31",
      selected: true,
      sheet: { name: "Sheet", raw, outcome: { ok: false, issues: [] } },
      content: JSON.stringify(raw),
    },
  ],
  setAside: [],
  answers: { nothingElse: "2026-01-31" },
  asking: true,
};
const setup = () => {
  const device = createMemoryStore();
  return { device, drafts: createImportDraftStore(() => device) };
};

describe("an unfinished import on this device", () => {
  it("comes back as it was, for the spreadsheet it is meant for", () => {
    const { drafts } = setup();
    expect(drafts.load("one")).toBeNull();
    expect(drafts.save("one", DRAFT)).toBe(true);
    expect(drafts.load("one")).toEqual(DRAFT);
    expect(drafts.load("two")).toBeNull();
    expect(drafts.load(undefined)).toBeNull();
  });
  it("never takes two months typed with the same values for copies of one file", () => {
    const { drafts } = setup();
    const month = {
      id: "1",
      date: "2026-01-31",
      selected: true,
      sheet: { name: "Sheet", raw, outcome: { ok: false as const, issues: [] } },
      fileName: "Typed by you",
      typed: [{ name: "Synthetic", isin: "", amount: "1.000,00" }],
    };
    const typed = { ...DRAFT, entries: [month, { ...month, id: "2", date: "2026-02-28" }] };
    drafts.save("one", typed);
    expect(drafts.load("one")).toEqual(typed);
  });
  it("begun without a spreadsheet, belongs to the first that is connected", () => {
    const { drafts } = setup();
    drafts.save(undefined, DRAFT);
    expect(drafts.load("one")).toEqual(DRAFT);
  });
  it("is gone once it is cleared, and is never offered when it was changed or is of another version", () => {
    const { device, drafts } = setup();
    drafts.save("one", DRAFT);
    const text = device.getItem(KEY) ?? "";
    for (const wrong of [text.replace("2026-01-31", "2026-01-30"), text.replace('"version":1', '"version":2'), "{"]) {
      expect(wrong).not.toBe(text);
      device.setItem(KEY, wrong);
      expect(drafts.load("one")).toBeNull();
    }
    device.setItem(KEY, text);
    drafts.clear();
    expect(device.getItem(KEY)).toBeNull();
  });
  it("says when it is too large or the store is blocked, and leaves no older copy behind", () => {
    const { device, drafts } = setup();
    drafts.save("one", DRAFT);
    expect(drafts.save("one", { ...DRAFT, answers: "x".repeat(2_000_000) })).toBe(false);
    expect(device.getItem(KEY)).toBeNull();
    // A full device refuses the newer copy, and the older one may not come back as if it were the latest.
    drafts.save("one", DRAFT);
    const full = createImportDraftStore(() => ({
      getItem: (key) => device.getItem(key),
      removeItem: (key) => {
        device.removeItem(key);
      },
      setItem: () => {
        throw new Error("full");
      },
    }));
    expect(full.save("one", { ...DRAFT, asking: false })).toBe(false);
    expect(drafts.load("one")).toBeNull();
    const blocked = createImportDraftStore(() => {
      throw new Error("blocked");
    });
    expect(blocked.save("one", DRAFT)).toBe(false);
    expect(blocked.load("one")).toBeNull();
    expect(() => {
      blocked.clear();
    }).not.toThrow();
  });
});

describe("a statement being typed on this device", () => {
  it("comes back for its own spreadsheet, beside an unfinished import and never instead of it", () => {
    const { device, drafts } = setup();
    const typed = createTypedDraftStore(() => device);
    const entry = { after: "2026-01-31" as IsoDate, step: 2, draft: { date: "2026-02-28" } };
    drafts.save("one", DRAFT);
    expect(typed.load("one")).toBeNull();
    expect(typed.save("one", entry)).toBe(true);
    expect(typed.load("one")).toEqual(entry);
    expect(typed.load("two")).toBeNull();
    typed.clear();
    expect(typed.load("one")).toBeNull();
    expect(drafts.load("one")).toEqual(DRAFT);
  });
});

describe("a draft kept before periods meant decimals", () => {
  const typed = { after: null, step: 1, draft: { amount: "1.234,56", shares: "1.500", cost: "12,5", name: "1.000" } };
  const marksOf = (kept: unknown): void => {
    expect(kept).toEqual({
      after: null,
      step: 1,
      // A name is not a figure.
      draft: { amount: "1\u02d9234,56", shares: "1\u02d9500", cost: "12,5", name: "1.000" },
    });
  };

  it("keeps what was meant: its thousands get the upper dot", () => {
    const device = createMemoryStore();
    const drafts = createTypedDraftStore(() => device, "kept");
    drafts.save("one", typed);
    // As it was written before: the same body, with nothing said about its marks.
    const stored = JSON.parse(device.getItem("kept") ?? "") as Record<string, unknown>;
    delete stored["marks"];
    device.setItem("kept", JSON.stringify(stored));
    marksOf(drafts.load("one"));
  });

  it("leaves a draft written now exactly as typed, where 1.500 is one and a half", () => {
    const device = createMemoryStore();
    const drafts = createTypedDraftStore(() => device, "kept");
    drafts.save("one", typed);
    expect(drafts.load("one")).toEqual(typed);
  });
});
