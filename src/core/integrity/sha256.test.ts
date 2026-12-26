import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "./sha256";

/** The platform's own SHA-256 (the test project has no DOM or Node typings, so its shape is stated here). */
const platform = (
  globalThis as unknown as { crypto: { subtle: { digest: (name: string, data: Uint8Array) => Promise<ArrayBuffer> } } }
).crypto.subtle;

/** Hides the platform's check for broken characters, as in a browser that lacks it, and returns how to put it back. */
function withoutNativeCheck(): () => void {
  const native = Object.getOwnPropertyDescriptor(String.prototype, "isWellFormed");
  if (native === undefined) throw new Error("This Node release has no String.prototype.isWellFormed to hide.");
  Reflect.deleteProperty(String.prototype, "isWellFormed");
  return () => {
    Object.defineProperty(String.prototype, "isWellFormed", native);
  };
}

describe("sha256Hex", () => {
  it.each([
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    [
      "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    ],
    ["é€😀", "df9226927fd572c1ee66eec85de1bb139497614899f36e4e90474cb71f6ef9d0"],
    ["FolioDash ledger record", "3b99e03659ac6f90f8d2312035b02f10765d08f0d7ca31a2ffbd3855d7f1f181"],
  ])("matches the published value for %j", (text, expected) => {
    expect(sha256Hex(text)).toBe(expected);
  });

  it("handles messages around the padding boundaries", () => {
    // 55, 56 and 64 bytes straddle the single-block and two-block padding cases.
    const hashes = [55, 56, 63, 64, 65].map((length) => sha256Hex("a".repeat(length)));
    expect(new Set(hashes).size).toBe(5);
    expect(sha256Hex("a".repeat(55))).toBe("9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318");
    expect(sha256Hex("a".repeat(56))).toBe("b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a");
    expect(sha256Hex("a".repeat(64))).toBe("ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb");
  });
});

// Every case runs on both routes: the browser's own check for broken characters, and the pattern used without it.
describe.each([
  ["the platform's own check", false],
  ["the pattern, in a browser without the check", true],
])("text the platform encoder would change, found by %s", (_, older) => {
  let restore = (): void => undefined;
  beforeEach(() => {
    if (older) restore = withoutNativeCheck();
  });
  afterEach(() => {
    restore();
    restore = () => undefined;
  });

  it("runs on the route it names", () => {
    expect("isWellFormed" in String.prototype).toBe(!older);
  });

  // Checksums already stored were computed with a lone surrogate written as its own three-byte form. These values come
  // from the implementation before the encoder was introduced, so a change here would break stored checksums.
  it.each([
    ["a\ud800b", "45e334b6c74ca5db8d8f8fcd1157fb31a2ebc9953e0d8d182e37b6b67e6a1705"],
    ["\udc00", "b2d612a08bec1f41120ebd961f62ef19678375b5788c70d3f8f4c02e345ed412"],
    ["x\ud83d", "1ab59e13d16333af9701315640edec807b1eb6892a1fcf2132eeb7a6068900a4"],
    ["ok \u{1F600} \ud83d", "f362b24946b1fc7d414a7103c79496be698f32e0c60e94710f211f6a5edd4424"],
  ])("keeps the stored checksum for %j", (text, expected) => {
    expect(sha256Hex(text)).toBe(expected);
  });

  it.each([
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["é€😀", "df9226927fd572c1ee66eec85de1bb139497614899f36e4e90474cb71f6ef9d0"],
  ])("matches the published value for the well-formed %j", (text, expected) => {
    expect(sha256Hex(text)).toBe(expected);
  });
});

describe("text of any content on both routes", () => {
  it("gives one checksum on both routes for text of any content, broken characters included", async () => {
    // Loose UTF-16 units, so most texts hold a lone half; its three bytes are what the platform encoder would replace.
    const unit = fc.constantFrom("a", "é", "€", "😀", "\ud800", "\udbff", "\udc00", "\udfff");
    await fc.assert(
      fc.property(fc.array(unit, { maxLength: 90 }), async (units) => {
        const text = units.join("");
        const bytes = Array.from(text).flatMap((character) => {
          const code = character.codePointAt(0) ?? 0;
          return code >= 0xd800 && code <= 0xdfff
            ? [0xed, 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f)]
            : [...new TextEncoder().encode(character)];
        });
        const digest = await platform.digest("SHA-256", Uint8Array.from(bytes));
        const expected = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
        const native = sha256Hex(text);
        const restore = withoutNativeCheck();
        let older: string;
        try {
          older = sha256Hex(text);
        } finally {
          restore();
        }
        expect([native, older]).toEqual([expected, expected]);
      }),
    );
  });
});
