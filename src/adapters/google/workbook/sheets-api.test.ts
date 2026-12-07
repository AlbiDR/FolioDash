import { describe, expect, it } from "vitest";
import { quotedRange, valuesUrl } from "./sheets-api";

describe("Sheets ranges and value URLs", () => {
  it("quotes a tab title, doubling its own apostrophes", () => {
    expect(quotedRange("Expenses")).toBe("'Expenses'");
    expect(quotedRange("Albi's log", "A:C")).toBe("'Albi''s log'!A:C");
  });
  it("encodes the workbook and range for reads and appends", () => {
    expect(valuesUrl("id/1", "'A b'!A:C", "read")).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/id%2F1/values/'A%20b'!A%3AC?valueRenderOption=UNFORMATTED_VALUE",
    );
    expect(valuesUrl("id", "Tab!A:C", "append")).toMatch(
      /\/values\/Tab!A%3AC:append\?valueInputOption=RAW&insertDataOption=INSERT_ROWS$/,
    );
  });
});
