import { MASK } from "../privacy-choice";

/**
 * What an amount looks like at every part of the way from its figure (0) to its mask (1). Three stretches:
 *   0 to FLAT      every digit is pressed flat and widens until it meets its neighbors, so the figure becomes one line
 *   FLAT to SHUT   the line runs to the one length its text size has, whatever the figure, with the sign at its free end
 *   SHUT to 1      the line parts into four pieces, and each draws together into its dot
 * Lengths are in hundredths of the text's own size, counted from the edge of the amount that never moves.
 */

/** Where the digits are one flat line, and where that line has the length every amount shares. */
export const FLAT = 0.62;
export const SHUT = 0.72;
/** The free end is flat this much earlier than the edge that never moves; and the line grows inside the digits. */
const RUN = 0.08;
const GROW = 0.2;
/** How far the line of a small and of a large text runs past its dots. */
const NEAR = 20;
const LONG = 200;
/** The pieces draw together one after another, and the end that looks at the fixed edge follows later than the other. */
const PIECE_STEP = 0.04;
const PIECE_TAIL = 0.24;
const QUICK = 0.8;
/** In large text each digit is pressed and widened by itself, and its strokes run full on the way. In smaller text the
 * figure is pressed as one piece: Safari redraws every part that moves, and a table shows thirty amounts at once. */
const FILL = 0.45;
const LARGE = 24;
export const isLarge = (style: InkStyle): boolean => style.size >= LARGE;
/** Inter's bullet as Chrome and Safari draw it: a circle of this width, its center at this height above the line. */
const DOT = 30.6;
export const MIDDLE = 35.4;
/** The middle of a line of Inter, whatever its height, above the line the text stands on. */
const CENTER = 36.4;
const TALL = 73;
const FAR = 9999;
const DOTS = MASK.length;

/** How wide Inter draws a character, and from where to where above the line it stands on. */
const ZERO = [57, 0, TALL] as const;
const GLYPHS: Readonly<Record<string, readonly [wide: number, low: number, high: number]>> = {
  "0": ZERO,
  "1": [30, 0, 73],
  "2": [51, 0, 73],
  "3": [54, 0, 73],
  "4": [59, 0, 73],
  "5": [53, 0, 73],
  "6": [54, 0, 73],
  "7": [50, 0, 73],
  "8": [54, 0, 73],
  "9": [54, 0, 73],
  "\u02d9": [15, 58, 73],
  ",": [16, -14, 11],
};

/** The measures of one text style, in hundredths of its size. */
export interface InkStyle {
  readonly key: string;
  /** The text's size in pixels. */
  readonly size: number;
  /** From one dot of the mask to the next. */
  readonly pitch: number;
  /** The space between letters. It follows each of them, so what a letter draws stands half of it before its middle. */
  readonly spacing: number;
  /** The room of one digit (every digit has the same), of the thousands mark and of the comma. */
  readonly digit: number;
  readonly point: number;
  readonly comma: number;
}

/** An amount's text in its parts, as `formatEuro` writes it. */
export interface AmountParts {
  readonly sign: string;
  readonly digits: string;
  readonly unit: string;
}

/** Splits an amount's text, or answers null for any other text, which simply changes. */
export function amountParts(text: string): AmountParts | null {
  const match = /^([+\u2212]?)([\d,\u02d9]+)(€)$/u.exec(text);
  return match === null ? null : { sign: match[1] ?? "", digits: match[2] ?? "", unit: match[3] ?? "" };
}

/** A chart's axis label, such as "+2,4k": its mask is the dots alone, so its sign and its suffix go into the line too. */
export function labelParts(text: string): AmountParts | null {
  return /^[+\u2212-]?[\d,\u02d9]+[kM]?$/u.test(text) ? { sign: "", digits: text, unit: "" } : null;
}

/** The same figure with every digit a zero: its shape, and nothing of its value. */
export const blanked = (digits: string): string => digits.replace(/\d/gu, "0");

const blend = (from: number, to: number, part: number): number => from + (to - from) * part;
const lead = (part: number): number => {
  const t = Math.min(1, Math.max(0, part));
  return t * (1 + QUICK - QUICK * t);
};
const roomOf = (style: InkStyle, character: string): number =>
  character === "\u02d9" ? style.point : character === "," ? style.comma : style.digit;

/** How thick a line of four round pieces is that holds the ink of four dots, by its length and the gaps in it. */
function thickness(long: number, gaps: readonly number[]): number {
  const ink = (wide: number): number =>
    gaps.reduce(
      (sum, gap) =>
        gap < wide
          ? sum - ((wide * wide) / 2) * Math.acos(gap / wide) + (gap / 2) * Math.sqrt(wide * wide - gap * gap)
          : sum,
      wide * long + Math.PI * wide * wide,
    );
  let thin = 0;
  let thick = DOT;
  for (let turn = 0; turn < 24; turn += 1) {
    const middle = (thin + thick) / 2;
    if (ink(middle) < Math.PI * DOT * DOT) thin = middle;
    else thick = middle;
  }
  return thick;
}

export interface LineInk {
  /** The keyframes of the line and of what stands at its free end: the sign, or the currency. */
  readonly line: Keyframe[];
  readonly end: (from: "left" | "right") => Keyframe[];
  /** How thick the line is when the digits have become it. */
  readonly bar: number;
}

const inks = new Map<string, LineInk>();

/** The line's keyframes for figures of one style and one format, `room` hundredths long at most. */
export function lineInk(style: InkStyle, digits: string, room = Infinity): LineInk {
  const own = Array.from(digits).reduce((sum, character) => sum + roomOf(style, character), 0);
  const long = Math.min(own, Math.max(room, DOTS * style.pitch));
  const key = `${style.key} ${long.toFixed(1)}`;
  const known = inks.get(key);
  if (known !== undefined) return known;

  const first = style.pitch / 2;
  const stretch = Math.min(1, Math.max(0, (style.size - 16) / 24));
  const shut = DOTS * style.pitch + NEAR + LONG * stretch;
  const bar = thickness(shut - first, [0, 0, 0]);
  const start = first - DOT / 2 + bar / 2;
  const piece = (shut - bar / 2 - start) / DOTS;
  const count = 28;
  const round = (value: number): number => Number(Math.max(0, value).toFixed(3));
  const line: Keyframe[] = [];
  const rides: { offset: number; by: number }[] = [];
  const draw = (offset: number, pieces: readonly (readonly [number, number])[], wide: number, by: number): void => {
    const next = (index: number): number => pieces[index + 1]?.[0] ?? FAR;
    line.push(
      // style-allow layout-motion: Veil's ink is a stroke in a drawing out of the flow: only paint changes and nothing beside it moves
      {
        offset,
        strokeWidth: `${String(round(wide))}px`,
        strokeDashoffset: `${String(-round(pieces[0]?.[0] ?? 0))}px`,
        strokeDasharray: pieces
          .map(([from, to], index) => `${String(round(to - from))}px ${String(round(next(index) - to))}px`)
          .join(" "),
      },
    );
    rides.push({ offset, by: by / 100 });
  };
  const whole = (long - bar) / DOTS;
  draw(
    FLAT,
    Array.from({ length: DOTS }, (_, index) => [bar / 2 + index * whole, bar / 2 + (index + 1) * whole] as const),
    bar,
    long - DOTS * style.pitch,
  );
  for (let step = 0; step <= count; step += 1) {
    const along = step / count;
    const go = (index: number, late: number): number =>
      lead((along - PIECE_STEP * index - late) / (1 - PIECE_STEP * (DOTS - 1) - PIECE_TAIL));
    const pieces = Array.from({ length: DOTS }, (_, index) => {
      const center = first + index * style.pitch;
      const from = blend(start + index * piece, center, go(index, PIECE_TAIL));
      return [from, Math.max(from, blend(start + (index + 1) * piece, center, go(index, 0)))] as const;
    });
    const gaps = pieces.slice(1).map(([from], index) => Math.max(0, from - (pieces[index]?.[1] ?? from)));
    const wide = thickness(
      pieces.reduce((sum, [from, to]) => sum + to - from, 0),
      gaps,
    );
    const free = pieces[DOTS - 1]?.[1] ?? 0;
    draw(SHUT + (1 - SHUT) * along, pieces, wide, free + wide / 2 - (first + (DOTS - 1) * style.pitch + DOT / 2));
  }
  // style-allow layout-motion: the same stroke, before the line has grown inside the digits
  const none = { ...line[0], strokeWidth: "0px" };
  const ink: LineInk = {
    line: [{ ...none, offset: 0 }, { ...none, offset: FLAT - GROW }, ...line],
    end: (from) => {
      const way = from === "right" ? -1 : 1;
      const frames = rides.map(({ offset, by }) => ({ offset, translate: `${(way * by).toFixed(4)}em 0px` }));
      return [{ ...frames[0], offset: 0 }, ...frames];
    },
    bar,
  };
  inks.set(key, ink);
  return ink;
}

/** The figure of a small text on its way into the line: pressed as one piece, from FLAT on it is gone. */
export function pressFrames(bar: number): Keyframe[] {
  const transformOrigin = `50% calc(50% + ${((CENTER - MIDDLE) / 100).toFixed(4)}em)`;
  const at = (offset: number, tall: number): Keyframe => ({
    offset,
    transform: `scale(1, ${tall.toFixed(4)})`,
    transformOrigin,
  });
  return [at(0, 1), at(FLAT, bar / TALL), at(FLAT, 0), at(1, 0)];
}

const pressed = new Map<string, Keyframe[]>();

/**
 * One character on its way into its own stretch of the line: pressed to the height of the line and widened to the room it
 * has, so it meets its neighbors. `last` is how far along the figure it stands, 0 at the edge that never moves, 1 at the
 * free end, which is flat a little earlier. From FLAT on the line takes over and the character is gone.
 */
export function digitFrames(style: InkStyle, character: string, bar: number, last: number): Keyframe[] {
  const until = FLAT - RUN * last;
  const key = `${style.key} ${character} ${bar.toFixed(2)} ${until.toFixed(3)}`;
  const known = pressed.get(key);
  if (known !== undefined) return known;
  const [wide, low, high] = GLYPHS[character] ?? ZERO;
  const tall = high - low;
  const down = MIDDLE - (low + high) / 2;
  const room = roomOf(style, character) + 1;
  const count = 12;
  const transformOrigin = `50% calc(50% + ${((CENTER - (low + high) / 2) / 100).toFixed(4)}em)`;
  const at = (along: number): Keyframe => {
    const spread = Math.min(1, along / 0.8) ** 1.5;
    const fill = FILL * wide * spread;
    const x = blend(wide, room, spread) / (wide + fill);
    const y = blend(tall, bar, along) / (tall + fill);
    return {
      "--veil-fill": `${((fill / 100) * style.size).toFixed(3)}px`,
      transform: `translateY(${((-down * spread) / 100).toFixed(4)}em) scale(${x.toFixed(4)}, ${y.toFixed(4)})`,
      transformOrigin,
    };
  };
  const gone: Keyframe = { ...at(1), transform: "translateY(0em) scale(1, 0)" };
  const frames: Keyframe[] = [
    ...Array.from({ length: count + 1 }, (_, step) => ({ ...at(step / count), offset: (until * step) / count })),
    { ...at(1), offset: FLAT },
    { ...gone, offset: FLAT },
    { ...gone, offset: 1 },
  ];
  pressed.set(key, frames);
  return frames;
}
