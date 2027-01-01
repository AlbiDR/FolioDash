/**
 * Keeps the hyphen of the bundled Inter at its own width where figures are tabular. `npm run build:text-font`.
 * Inter's tabular figures (`tnum`) also swap the hyphen for one as wide as a digit, so "Small-Cap" read as "Small - Cap",
 * and the setting could not be given to the whole app. Here the hyphen is swapped for itself, and so is the raised one Inter
 * draws between capitals and digits, as in "EUR-Hedged" and "1-3": two entries of one table change, no glyph does. A minus sign is another character and stays as wide as a digit. Running it twice changes nothing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

const FONT = resolve("src/interfaces/web/public/fonts/inter-latin.woff2");
const HEADER = 48;
/** The tables a WOFF2 file names by number (W3C WOFF2, section 5.1), up to the last one Inter has; 63 spells a name out. */
const NAMED = [
  ..."cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH".split(
    " ",
  ),
  ..."PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc".split(
    " ",
  ),
  ..."bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill".split(
    " ",
  ),
];

interface Directory {
  readonly end: number;
  readonly starts: ReadonlyMap<string, number>;
}

/** Where each table starts once the file is unpacked. */
function directoryOf(file: Buffer): Directory {
  let at = HEADER;
  let start = 0;
  const number = (): number => {
    let value = 0;
    for (;;) {
      const byte = file.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  const starts = new Map<string, number>();
  for (let left = file.readUInt16BE(12); left > 0; left -= 1) {
    const flags = file.readUInt8(at++);
    let tag = NAMED[flags & 63];
    if (tag === undefined) {
      tag = file.toString("latin1", at, at + 4);
      at += 4;
    }
    const plain = number();
    const outline = tag === "glyf" || tag === "loca";
    const transformed = outline ? flags >> 6 !== 3 : flags >> 6 !== 0;
    starts.set(tag, start);
    start += transformed ? number() : plain;
  }
  return { end: at, starts };
}

function tableAt(directory: Directory, tag: string): number {
  const start = directory.starts.get(tag);
  if (start === undefined) throw new Error(`The font has no ${tag} table.`);
  return start;
}

/** The glyph of a character, from the font's format 4 character map. */
function glyphOf(data: Buffer, cmap: number, character: number): number {
  const u16 = (at: number): number => data.readUInt16BE(at);
  for (let table = 0; table < u16(cmap + 2); table += 1) {
    const map = cmap + data.readUInt32BE(cmap + 8 + table * 8);
    if (u16(map) !== 4) continue;
    const doubled = u16(map + 6);
    for (let segment = 0; segment < doubled; segment += 2) {
      if (u16(map + 14 + segment) < character) continue;
      const first = u16(map + 16 + doubled + segment);
      if (first > character) return 0;
      const delta = u16(map + 16 + doubled * 2 + segment);
      const offsetAt = map + 16 + doubled * 3 + segment;
      const offset = u16(offsetAt);
      if (offset === 0) return (character + delta) & 0xffff;
      const glyph = u16(offsetAt + offset + (character - first) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
  }
  throw new Error("The font has no character map of format 4.");
}

/** One table that swaps single glyphs: where its coverage and its first substitute stand. */
interface Swap {
  readonly coverage: number;
  readonly substitutes: number;
}

/** The other forms the font has for a glyph, whichever rule asks for them. */
function formsOf(data: Buffer, gsub: number, glyph: number, except: readonly Swap[]): number[] {
  const u16 = (at: number): number => data.readUInt16BE(at);
  const lookups = gsub + u16(gsub + 8);
  const forms: number[] = [];
  for (let index = 0; index < u16(lookups); index += 1) {
    const lookup = lookups + u16(lookups + 2 + index * 2);
    for (let entry = 0; entry < u16(lookup + 4); entry += 1) {
      let table = lookup + u16(lookup + 6 + entry * 2);
      let kind = u16(lookup);
      if (kind === 7) {
        kind = u16(table + 2);
        table += data.readUInt32BE(table + 4);
      }
      if (kind !== 1 || except.some(({ substitutes }) => substitutes === table + 6)) continue;
      const place = placeIn(data, table + u16(table + 2), glyph);
      if (place === null) continue;
      forms.push(u16(table) === 1 ? (glyph + u16(table + 4)) & 0xffff : u16(table + 6 + place * 2));
    }
  }
  return forms;
}

/** The single substitutions of a feature. */
function substitutionsOf(data: Buffer, gsub: number, feature: string): Swap[] {
  const u16 = (at: number): number => data.readUInt16BE(at);
  const features = gsub + u16(gsub + 6);
  const lookups = gsub + u16(gsub + 8);
  const used = new Set<number>();
  for (let index = 0; index < u16(features); index += 1) {
    const record = features + 2 + index * 6;
    if (data.toString("latin1", record, record + 4) !== feature) continue;
    const table = features + u16(record + 4);
    for (let entry = 0; entry < u16(table + 2); entry += 1) used.add(u16(table + 4 + entry * 2));
  }
  return [...used].flatMap((index) => {
    const lookup = lookups + u16(lookups + 2 + index * 2);
    if (u16(lookup) !== 1) throw new Error(`${feature} is not a single substitution.`);
    return Array.from({ length: u16(lookup + 4) }, (_, entry) => {
      const table = lookup + u16(lookup + 6 + entry * 2);
      if (u16(table) !== 2) throw new Error(`${feature} lists no substitute of its own for each glyph.`);
      return { coverage: table + u16(table + 2), substitutes: table + 6 };
    });
  });
}

/** The place of a glyph in a coverage table, or null. */
function placeIn(data: Buffer, coverage: number, glyph: number): number | null {
  const u16 = (at: number): number => data.readUInt16BE(at);
  const count = u16(coverage + 2);
  if (u16(coverage) === 1) {
    for (let index = 0; index < count; index += 1) if (u16(coverage + 4 + index * 2) === glyph) return index;
    return null;
  }
  for (let index = 0; index < count; index += 1) {
    const range = coverage + 4 + index * 6;
    if (glyph >= u16(range) && glyph <= u16(range + 2)) return u16(range + 4) + glyph - u16(range);
  }
  return null;
}

const file = readFileSync(FONT);
if (file.readUInt32BE(28) !== 0 || file.readUInt32BE(40) !== 0) throw new Error("The font carries blocks this drops.");
const directory = directoryOf(file);
const data = brotliDecompressSync(file.subarray(directory.end, directory.end + file.readUInt32BE(20)));
const hyphen = glyphOf(data, tableAt(directory, "cmap"), 0x2d);
const gsub = tableAt(directory, "GSUB");
const tabular = substitutionsOf(data, gsub, "tnum");
let found = false;
let changed = false;
for (const form of new Set([hyphen, ...formsOf(data, gsub, hyphen, tabular)])) {
  for (const { coverage, substitutes } of tabular) {
    const place = placeIn(data, coverage, form);
    if (place === null) continue;
    found = true;
    if (data.readUInt16BE(substitutes + place * 2) === form) continue;
    data.writeUInt16BE(form, substitutes + place * 2);
    changed = true;
  }
}
if (!found) throw new Error("The font's tabular figures do not name the hyphen.");
if (changed) {
  const packed = brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  });
  const next = Buffer.alloc(Math.ceil((directory.end + packed.length) / 4) * 4);
  file.copy(next, 0, 0, directory.end);
  packed.copy(next, directory.end);
  next.writeUInt32BE(next.length, 8);
  next.writeUInt32BE(packed.length, 20);
  writeFileSync(FONT, next);
}
console.log(
  changed ? "The hyphen keeps its own width among tabular figures." : "The hyphen already keeps its own width.",
);
