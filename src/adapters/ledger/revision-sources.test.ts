import { describe, expect, it } from "vitest";
import { twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";

const receipt = (revision: string) => ({ commandId: revision, revision, requestHash: "synthetic" });

describe("revision-specific bank sources", () => {
  it("replaces the effective sources while retaining earlier committed evidence", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    const before = [...sheet.rows];
    const first = sources[0];
    if (first === undefined) throw new Error("missing fixture");
    const corrected = { ...first, commandId: "reviewed-boundary" };
    store.publishWithSources(
      { ...ledger, revision: "replacement" },
      receipt("replacement"),
      [corrected],
      ledger.revision,
    );
    expect(sheet.rows.slice(0, before.length)).toEqual(before);
    expect(store.load()).toMatchObject({ status: "ok", state: { revision: "replacement" } });
    expect(store.loadSources()).toEqual({ status: "ok", sources: [corrected] });
    expect(store.recoveryTarget()).toBe(ledger.revision);
    expect(store.loadRevision(ledger.revision)).toEqual({ status: "ok", state: ledger, sources });
    expect(store.loadRevision("replacement")).toEqual({
      status: "ok",
      state: { ...ledger, revision: "replacement" },
      sources: [corrected],
      recoveryTarget: ledger.revision,
    });
    store.publish({ ...ledger, revision: "later" }, receipt("later"));
    expect(store.loadSources()).toEqual({ status: "ok", sources: [corrected] });
    expect(store.recoveryTarget()).toBe(ledger.revision);
    expect(JSON.parse([...sheet.rows].reverse().find((row) => row.type === "META")?.payload ?? "{}")).toMatchObject({
      schema: 2,
    });
  });

  it("supports an empty effective set and refuses duplicate dates before writing", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    const first = sources[0];
    if (first === undefined) throw new Error("missing fixture");
    const before = [...sheet.rows];
    expect(() => {
      store.publishWithSources({ ...ledger, revision: "bad" }, receipt("bad"), [first, first]);
    }).toThrow();
    expect(() => {
      store.publishWithSources({ ...ledger, revision: "bad" }, receipt("bad"), [
        { ...first, date: "2024-01-31" as typeof first.date },
      ]);
    }).toThrow();
    expect(sheet.rows).toEqual(before);
    store.publishWithSources({ ...ledger, revision: "empty" }, receipt("empty"), []);
    expect(store.loadSources()).toEqual({ status: "ok", sources: [] });
    expect(store.loadRevision("missing").status).toBe("damaged");
  });

  it("rejects a legacy commit appended after a format upgrade", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    store.publishWithSources({ ...ledger, revision: "upgraded" }, receipt("upgraded"), sources);
    const start = sheet.rows.length;
    store.publish({ ...ledger, revision: "stale-writer" }, receipt("stale-writer"));
    const header = sheet.rows[start];
    const commit = sheet.rows.at(-1);
    if (header === undefined || commit === undefined) throw new Error("missing rows");
    const payload = canonicalJson({ schema: 1, funds: ledger.funds });
    sheet.rows[start] = { ...header, payload, checksum: sha256Hex(payload) };
    const block = sheet.rows.slice(start, -1);
    sheet.rows[sheet.rows.length - 1] = {
      ...commit,
      checksum: sha256Hex(canonicalJson(block.map((row) => [row.type, row.payload]))),
    };
    const loaded = store.load();
    expect(loaded.status).toBe("damaged");
    if (loaded.status !== "damaged") throw new Error("expected damaged ledger");
    expect(loaded.message).toContain("older version");
  });

  it("reuses committed bank sources instead of copying their contents on every later save", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    store.publishWithSources({ ...ledger, revision: "upgrade" }, receipt("upgrade"), sources, ledger.revision);
    const afterUpgrade = sheet.rows.length;
    for (let index = 0; index < 20; index++) {
      const revision = `successor-${String(index)}`;
      store.publish({ ...ledger, revision }, receipt(revision));
    }
    const appended = sheet.rows.slice(afterUpgrade);
    expect(appended.filter((row) => row.type === "SOURCE")).toHaveLength(40);
    expect(appended.filter((row) => row.type === "SOURCE").every((row) => row.payload.length < 140)).toBe(true);
    expect(store.loadSources()).toEqual({ status: "ok", sources });
    expect(store.loadRevision(ledger.revision)).toEqual({ status: "ok", state: ledger, sources });
  });

  it("names an earlier statement by its row and the hash of its whole text in a format 2 history", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    const stored = sheet.rows.flatMap((row, index) => (row.type === "SOURCE" ? [index] : []));
    expect(stored).toHaveLength(2);
    store.publishWithSources({ ...ledger, revision: "upgrade" }, receipt("upgrade"), sources, ledger.revision);
    store.publish({ ...ledger, revision: "later" }, receipt("later"));
    // Each statement is one piece here, so the piece's text is the whole statement, hashed as it was written.
    const expected = stored.map((index) => {
      const piece = JSON.parse(sheet.rows[index]?.payload ?? "") as { readonly d: string; readonly n: number };
      expect(piece.n).toBe(1);
      return `{"h":"${sha256Hex(piece.d)}","r":${String(index)}}`;
    });
    for (const revision of ["upgrade", "later"])
      expect(
        sheet.rows.filter((row) => row.revision === revision && row.type === "SOURCE").map((row) => row.payload),
      ).toEqual(expected);
    expect(store.loadSources()).toEqual({ status: "ok", sources });
  });

  it("rejects a reference to the right row under another hash, and one to a row holding no statement", () => {
    for (const change of ["hash", "row"] as const) {
      const { store, sheet, ledger, sources } = twoSavedMonths();
      const start = sheet.rows.length;
      store.publishWithSources({ ...ledger, revision: "upgrade" }, receipt("upgrade"), sources, ledger.revision);
      const index = sheet.rows.findIndex((row, at) => at >= start && row.type === "SOURCE");
      const row = sheet.rows[index];
      const commit = sheet.rows.at(-1);
      if (row === undefined || commit === undefined) throw new Error("missing rows");
      const reference = JSON.parse(row.payload) as { readonly r: number; readonly h: string };
      const payload = canonicalJson(change === "hash" ? { ...reference, h: "0".repeat(64) } : { ...reference, r: 0 });
      sheet.rows[index] = { ...row, payload, checksum: sha256Hex(payload) };
      const block = sheet.rows.slice(start, -1);
      sheet.rows[sheet.rows.length - 1] = {
        ...commit,
        checksum: sha256Hex(canonicalJson(block.map((item) => [item.type, item.payload]))),
      };
      const refused = { status: "damaged", message: "A stored statement reference is invalid." };
      expect(store.loadSources()).toEqual(refused);
      expect(store.load()).toEqual(refused);
    }
  });

  it("rejects an invalid source reference even when the enclosing commit checksum is recomputed", () => {
    const { store, sheet, ledger, sources } = twoSavedMonths();
    const start = sheet.rows.length;
    store.publishWithSources({ ...ledger, revision: "upgrade" }, receipt("upgrade"), sources, ledger.revision);
    const index = sheet.rows.findIndex((row, rowIndex) => rowIndex >= start && row.type === "SOURCE");
    const row = sheet.rows[index];
    const commit = sheet.rows.at(-1);
    if (row === undefined || commit === undefined) throw new Error("missing rows");
    const payload = canonicalJson({ r: 0, h: "0".repeat(64) });
    sheet.rows[index] = { ...row, payload, checksum: sha256Hex(payload) };
    const block = sheet.rows.slice(start, -1);
    sheet.rows[sheet.rows.length - 1] = {
      ...commit,
      checksum: sha256Hex(canonicalJson(block.map((item) => [item.type, item.payload]))),
    };
    expect(store.load().status).toBe("damaged");
    expect(store.loadSources().status).toBe("damaged");
  });
});
