import { readFileSync } from "node:fs";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { pngContent } from "../../../scripts/artifacts/png-content.ts";

const original = readFileSync("src/interfaces/web/public/icons/favicon-48.png");
function repack(changePixel = false): Buffer {
  const chunks: Buffer[] = [original.subarray(0, 8)];
  for (let offset = 8; offset < original.length;) {
    const length = original.readUInt32BE(offset);
    const end = offset + length + 12;
    if (original.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      const rows = inflateSync(original.subarray(offset + 8, end - 4));
      if (changePixel) rows[5] = (rows[5] ?? 0) ^ 1;
      const data = deflateSync(rows, { level: 0 });
      const body = Buffer.concat([Buffer.from("IDAT"), data]);
      const header = Buffer.alloc(4);
      header.writeUInt32BE(data.length);
      const checksum = Buffer.alloc(4);
      checksum.writeUInt32BE(crc32(body));
      chunks.push(header, body, checksum);
    } else chunks.push(original.subarray(offset, end));
    offset = end;
  }
  return Buffer.concat(chunks);
}

describe("PNG content integrity", () => {
  it("accepts identical artwork encoded with different compression", () => {
    const repacked = repack();
    expect(repacked.equals(original)).toBe(false);
    expect(pngContent(repacked)).toStrictEqual(pngContent(original));
  });
  it("detects changed pixels even with valid checksums", () => {
    expect(pngContent(repack(true))).not.toStrictEqual(pngContent(original));
  });
  it("rejects damaged checksums and truncated files", () => {
    const damaged = Buffer.from(original);
    damaged[45] = (damaged[45] ?? 0) ^ 1;
    expect(() => pngContent(damaged)).toThrow(/checksum/u);
    expect(() => pngContent(original.subarray(0, -2))).toThrow();
  });
});
