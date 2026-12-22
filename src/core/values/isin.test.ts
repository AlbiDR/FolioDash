import { describe, expect, it } from "vitest";
import { fundIdFor, nameFundId, parseFundId, parseIsin, shownIsin } from "./isin";

describe("parseIsin", () => {
  // Public ISO 6166 example identifiers, not holdings.
  it.each(["US0378331005", "AU0000XVGZA3", "GB0002634946"])("accepts %s", (isin) => {
    expect(parseIsin(isin)).toBe(isin);
  });

  it("returns the canonical form for padded or lower-case input", () => {
    expect(parseIsin("  us0378331005 ")).toBe("US0378331005");
  });

  it("rejects a wrong check digit", () => {
    expect(parseIsin("US0378331006")).toBeNull();
  });

  it.each(["", "US037833100", "US03783310055", "1S0378331005", "US0378331O05 ", "US-378331005"])(
    "rejects malformed input %j",
    (value) => {
      expect(parseIsin(value)).toBeNull();
    },
  );
});

describe("the identity of a fund with no ISIN", () => {
  it("is the same code for a name whatever its capitals and spacing, and passes as a fund identity", () => {
    const id = nameFundId("Synthetic  Pension Fund ");
    expect(id).toMatch(/^NAME-[0-9A-F]{16}$/);
    expect(nameFundId("synthetic pension fund")).toBe(id);
    expect(nameFundId("Synthetic Pension Fund 2")).not.toBe(id);
    expect(parseFundId(id)).toBe(id);
    expect(parseIsin(id)).toBeNull();
    expect(shownIsin(id)).toBeNull();
    expect(shownIsin("US0378331005")).toBe("US0378331005");
  });

  it("stands in only for an empty ISIN, never for a wrong one", () => {
    expect(fundIdFor("  ", "Synthetic")).toBe(nameFundId("Synthetic"));
    expect(fundIdFor("US0378331006", "Synthetic")).toBeNull();
    expect(fundIdFor("us0378331005", "Synthetic")).toBe("US0378331005");
  });
});
