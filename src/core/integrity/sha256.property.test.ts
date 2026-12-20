import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./sha256";

/** The platform's own SHA-256 (the test project has no DOM or Node typings, so its shape is stated here). */
const platform = (
  globalThis as unknown as { crypto: { subtle: { digest: (name: string, data: Uint8Array) => Promise<ArrayBuffer> } } }
).crypto.subtle;

async function platformHash(text: string): Promise<string> {
  const digest = await platform.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

describe("sha256Hex against the platform", () => {
  it("matches the platform SHA-256 for any well-formed text", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 300 }), async (text) => {
        expect(sha256Hex(text)).toBe(await platformHash(text));
      }),
    );
  });

  it("matches the platform SHA-256 at every length around the block boundaries", async () => {
    for (let length = 0; length <= 200; length++) {
      const text = "é".repeat(length) + "a".repeat(length % 7);
      expect(sha256Hex(text)).toBe(await platformHash(text));
    }
  });
});
