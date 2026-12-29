/**
 * Writes the app's one-character font for the thousands mark `˙` (U+02D9), which the bundled Inter has no glyph for:
 * a round dot of the point's size, standing with its top at the height of the digits. `npm run build:dot-font`.
 * The dot is drawn here, so it carries no one else's licence, and every device shows the same one.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const UNITS = 1000;
/** Inter's digit height and the room its point takes, in thousandths of the text size. */
const TOP = 727;
const ADVANCE = 280;
const ASCENT = 969;
const DESCENT = 242;
/** One weight, between the regular and the semibold text the app sets: it must cover the same weights as Inter's face. */
const WEIGHT = 500;
const ACROSS = 166;

class Bytes {
  readonly out: number[] = [];
  u8(value: number): this {
    this.out.push(value & 0xff);
    return this;
  }
  u16(value: number): this {
    return this.u8(value >> 8).u8(value);
  }
  u32(value: number): this {
    return this.u16(Math.floor(value / 0x10000)).u16(value % 0x10000);
  }
  zeros(count: number): this {
    for (let at = 0; at < count; at += 1) this.u8(0);
    return this;
  }
}

/** A circle as eight quadratic curves, which TrueType draws to within a thousandth of a true one. */
function circle(across: number): Bytes {
  const radius = across / 2;
  const center = { x: ADVANCE / 2, y: TOP - radius };
  const control = radius / Math.cos(Math.PI / 8);
  // Clockwise, as TrueType fills: an on-curve point, then the control point before the next.
  const points = Array.from({ length: 16 }, (_, index) => {
    const angle = -(index * Math.PI) / 8;
    const far = index % 2 === 0 ? radius : control;
    return {
      x: Math.round(center.x + far * Math.cos(angle)),
      y: Math.round(center.y + far * Math.sin(angle)),
      on: index % 2 === 0,
    };
  });
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const glyph = new Bytes();
  glyph
    .u16(1)
    .u16(Math.min(...xs))
    .u16(Math.min(...ys))
    .u16(Math.max(...xs))
    .u16(Math.max(...ys));
  glyph.u16(points.length - 1).u16(0);
  for (const point of points) glyph.u8(point.on ? 1 : 0);
  let last = 0;
  for (const { x } of points) {
    glyph.u16((x - last) & 0xffff);
    last = x;
  }
  last = 0;
  for (const { y } of points) {
    glyph.u16((y - last) & 0xffff);
    last = y;
  }
  return glyph;
}

function font(weight: number, across: number): Uint8Array {
  const glyph = circle(across);
  while (glyph.out.length % 4 !== 0) glyph.u8(0);
  const names = [
    [1, "FolioDash Dot"],
    [2, "Regular"],
    [3, `FolioDash Dot ${String(weight)}`],
    [4, `FolioDash Dot ${String(weight)}`],
    [6, `FolioDashDot-${String(weight)}`],
  ] as const;
  const name = new Bytes()
    .u16(0)
    .u16(names.length)
    .u16(6 + names.length * 12);
  const text = new Bytes();
  for (const [id, value] of names) {
    name
      .u16(3)
      .u16(1)
      .u16(0x409)
      .u16(id)
      .u16(value.length * 2)
      .u16(text.out.length);
    for (const character of value) text.u16(character.charCodeAt(0));
  }
  name.out.push(...text.out);

  const head = new Bytes().u32(0x10000).u32(0x10000).u32(0).u32(0x5f0f3cf5).u16(0x000b).u16(UNITS).zeros(16);
  head.u16(0).u16(0).u16(ADVANCE).u16(TOP).u16(0).u16(8).u16(2).u16(0).u16(0);
  const hhea = new Bytes()
    .u32(0x10000)
    .u16(ASCENT)
    .u16(-DESCENT & 0xffff)
    .u16(0)
    .u16(ADVANCE)
    .u16(0)
    .u16(0);
  hhea.u16(ADVANCE).u16(1).u16(0).zeros(10).u16(0).u16(2);
  const maxp = new Bytes().u32(0x10000).u16(2).u16(16).u16(1).u16(0).u16(0).u16(2).zeros(16);
  const hmtx = new Bytes()
    .u16(ADVANCE)
    .u16(0)
    .u16(ADVANCE)
    .u16(ADVANCE / 2 - across / 2);
  // One segment for the dot and the closing one every format-4 table ends with.
  const cmap = new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12);
  cmap.u16(4).u16(32).u16(0).u16(4).u16(4).u16(1).u16(0).u16(0x02d9).u16(0xffff).u16(0);
  cmap
    .u16(0x02d9)
    .u16(0xffff)
    .u16((1 - 0x02d9) & 0xffff)
    .u16(1)
    .u16(0)
    .u16(0);
  const loca = new Bytes()
    .u16(0)
    .u16(0)
    .u16(glyph.out.length / 2);
  const os2 = new Bytes().u16(4).u16(ADVANCE).u16(weight).u16(5).u16(0).zeros(16).u16(0).zeros(10);
  os2.zeros(16).u32(0x464c4444).u16(0x40).u16(0x02d9).u16(0x02d9);
  os2
    .u16(ASCENT)
    .u16(-DESCENT & 0xffff)
    .u16(0)
    .u16(ASCENT)
    .u16(DESCENT)
    .u32(1)
    .u32(0);
  os2.u16(546).u16(TOP).u16(0).u16(32).u16(1);
  const post = new Bytes().u32(0x30000).zeros(28);

  const tables = [
    ["OS/2", os2],
    ["cmap", cmap],
    ["glyf", glyph],
    ["head", head],
    ["hhea", hhea],
    ["hmtx", hmtx],
    ["loca", loca],
    ["maxp", maxp],
    ["name", name],
    ["post", post],
  ] as const;
  const sum = (bytes: readonly number[]): number => {
    let total = 0;
    for (let at = 0; at < bytes.length; at += 4)
      total =
        (total +
          new Bytes()
            .u8(bytes[at] ?? 0)
            .u8(bytes[at + 1] ?? 0)
            .u8(bytes[at + 2] ?? 0)
            .u8(bytes[at + 3] ?? 0)
            .out.reduce((value, byte) => value * 256 + byte, 0)) %
        0x100000000;
    return total;
  };
  const file = new Bytes()
    .u32(0x10000)
    .u16(tables.length)
    .u16(128)
    .u16(3)
    .u16(tables.length * 16 - 128);
  let offset = 12 + tables.length * 16;
  let headAt = 0;
  const body = new Bytes();
  for (const [tag, table] of tables) {
    for (const character of tag) file.u8(character.charCodeAt(0));
    file.u32(sum(table.out)).u32(offset).u32(table.out.length);
    if (tag === "head") headAt = offset;
    body.out.push(...table.out);
    body.zeros((4 - (table.out.length % 4)) % 4);
    offset = 12 + tables.length * 16 + body.out.length;
  }
  const whole = [...file.out, ...body.out];
  const adjust = (0xb1b0afba - sum(whole) + 0x100000000) % 0x100000000;
  whole.splice(headAt + 8, 4, ...new Bytes().u32(adjust).out);
  return Uint8Array.from(whole);
}

writeFileSync(resolve("src/interfaces/web/public/fonts/thousands-dot.ttf"), font(WEIGHT, ACROSS));
