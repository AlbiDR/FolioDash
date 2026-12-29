import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { scriptLiteral } from "../../../scripts/lib/page-script.ts";

describe("writing a value into page code", () => {
  it("reads back as the same text and holds no unsafe character", () => {
    const text = "</script> \u2028 \u2029 \\ \" ' `${x}` 900,00\n";
    const literal = scriptLiteral(text);
    expect(literal).not.toMatch(/[<>\u2028\u2029]/);
    expect(runInNewContext(literal)).toBe(text);
  });
});
