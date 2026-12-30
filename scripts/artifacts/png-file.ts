// Writes pixels as a PNG file, without an image library.

import { constants, crc32, deflateSync } from "node:zlib";

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/** The neighbor a pixel is most likely to look like: left, above or above left (the Paeth predictor of the PNG standard). */
function paeth(left: number, above: number, corner: number): number {
  const guess = left + above - corner;
  const [toLeft, toAbove, toCorner] = [Math.abs(guess - left), Math.abs(guess - above), Math.abs(guess - corner)];
  if (toLeft <= toAbove && toLeft <= toCorner) return left;
  return toAbove <= toCorner ? above : corner;
}

/**
 * Every row stores how each pixel differs from its likeliest neighbor, which packs to about half of the plain values for
 * these soft gradients. An icon with no transparent pixel is stored without its opacity.
 */
export function png(size: number, pixels: Uint8Array): Buffer {
  const opaque = pixels.every((value, index) => index % 4 !== 3 || value === 255);
  const channels = opaque ? 3 : 4;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, opaque ? 2 : 6, 0, 0, 0], 8); // 8 bits, RGB or RGBA
  const rows = Buffer.alloc((size * channels + 1) * size);
  const at = (row: number, column: number, channel: number): number =>
    row < 0 || column < 0 ? 0 : (pixels[(row * size + column) * 4 + channel] ?? 0);
  let next = 0;
  for (let row = 0; row < size; row++) {
    rows[next++] = 4; // Paeth filter
    for (let column = 0; column < size; column++)
      for (let channel = 0; channel < channels; channel++) {
        const likely = paeth(
          at(row, column - 1, channel),
          at(row - 1, column, channel),
          at(row - 1, column - 1, channel),
        );
        rows[next++] = (at(row, column, channel) - likely) & 255;
      }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9, strategy: constants.Z_FILTERED })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}
