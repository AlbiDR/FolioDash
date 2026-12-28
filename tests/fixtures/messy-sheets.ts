import type { RawCell, RawSheet } from "../../src/core/statements/raw-sheet";
import { FORMULA, number, text } from "./synthetic-fideuram-sheet";

/**
 * Bank sheets broken the way people and programs break them, made by rule and not by a list of known mistakes: every
 * cell in every form, every row and column lost, repeated or moved. Every value is synthetic.
 */
export interface MessySheet {
  readonly mistake: string;
  readonly sheet: RawSheet;
}

type Cell = RawCell | undefined;
type Cells = readonly (readonly Cell[])[];

const HEADER = [
  undefined,
  "Categoria / Nome prodotto",
  undefined,
  "Numero contratto / conto",
  "Intestatari / ISIN",
  "Data di sottoscrizione",
  "Quantità",
  "Prezzo",
  "Cambio ",
  "Prezzo medio di carico ",
  "Cambio di carico ",
  "Rischio (VaR) ",
  "Controvalore (€) ",
].map((label) => (label === undefined ? undefined : text(label)));

function line(cells: Readonly<Record<string, RawCell>>): readonly Cell[] {
  return Array.from("ABCDEFGHIJKLM", (column) => cells[column]);
}

const category = (name: string, value: string) => line({ C: text(`  ${name}`), M: number(value) });
const contract = (name: string, code: string, value: string) =>
  line({ B: text(name), D: text(code), E: text("EXAMPLE HOLDER"), F: text("01/02/2025"), M: number(value) });
const fund = (name: string, isin: string, shares: string, price: string, value: string, more = {}) =>
  line({
    B: text(name),
    E: text(isin),
    G: number(shares, "#,###,##0.000 "),
    H: text(price),
    L: number("0.05", "0.00% "),
    M: number(value),
    ...more,
  });

/** Three funds, one of them in dollars, a Foglio without an ISIN and an account, in the bank's own form. */
export function cleanSheet(): RawSheet {
  return {
    date1904: false,
    rows: [
      line({}),
      HEADER,
      category("Fondi", "4745.52"),
      contract("EXAMPLE HOUSE A", "000000AA000", "2129.62"),
      fund("Example Fund A", "US0378331005", "123.456", "17,250€ ", "2129.62", { J: text("15,1000€ ") }),
      contract("EXAMPLE HOUSE B", "000000BB000", "2615.9"),
      fund("Example Fund B", "AU0000XVGZA3", "50.5", "40,000$ ", "1616", {
        I: text("1,250 "),
        J: text("36,0000$ "),
        K: text("1,2000 "),
      }),
      fund("Example Fund C", "GB0002634946", "10", "99,990€ ", "999.9", { J: text("80,0000€ ") }),
      category("Fogli", "300.73"),
      contract("EXAMPLE FOGLI", "000000CC000", "300.73"),
      line({ B: text("Example Foglio 1"), L: number("0.08", "0.00% "), M: number("300.72999999999996") }),
      category("Conti correnti", "500"),
      contract("CURRENT ACCOUNT", "0000/00000000", "500"),
      line({ B: text("  Totale visualizzato"), M: text("5.546,25  € ") }),
    ],
  };
}

const FULL_WIDTH = (value: string) => value.replace(/\d/gu, (digit) => String.fromCodePoint(0xff10 + Number(digit)));
const ARABIC = (value: string) => value.replace(/\d/gu, (digit) => String.fromCodePoint(0x660 + Number(digit)));

/** What a slip of the hand, another keyboard, another country's settings or another program does to written text. */
function rewritten(value: string): [string, string][] {
  const letters = Array.from(value);
  const digits = value.replace(/[^\d.,-]/gu, "");
  const swapped = value.replace(/[.,]/gu, (mark) => (mark === "." ? "," : "."));
  const plain = Number(digits.includes(",") ? digits.replaceAll(".", "").replace(",", ".") : digits);
  const figure = digits !== "" && Number.isFinite(plain);
  return [
    ["nothing left", ""],
    ["a space only", " "],
    ["a dash", "-"],
    ["n/d", "n/d"],
    ["N.D.", "N.D."],
    ["a question mark", "?"],
    ["#N/A", "#N/A"],
    ["#REF!", "#REF!"],
    ["#######", "#######"],
    ["zero", "0"],
    ["TRUE", "TRUE"],
    ["a note", "check this"],
    ["an emoji added", `${value}😀`],
    ["spaces cut", value.trim()],
    ["hard spaces around", `\u00a0${value}\u00a0`],
    ["an invisible mark", `${value.slice(0, 2)}\u200b${value.slice(2)}`],
    ["a direction mark", `\u200e${value}`],
    ["a line break", `${value}\n`],
    ["an apostrophe", `'${value}`],
    ["capitals", value.toUpperCase()],
    ["small letters", value.toLowerCase()],
    ["accents split", value.normalize("NFD")],
    ["full-width digits", FULL_WIDTH(value)],
    ["Arabic digits", ARABIC(value)],
    ["O for 0", value.replaceAll("0", "O")],
    ["l for 1", value.replaceAll("1", "l")],
    ["marks swapped", swapped],
    ["marks removed", value.replace(/[.,]/gu, "")],
    ["a space for thousands", value.replaceAll(".", " ")],
    ["an apostrophe for thousands", value.replaceAll(".", "'")],
    ["dollars for euros", value.replaceAll("€", "$")],
    ["euros for dollars", value.replaceAll("$", "€")],
    ["no currency", value.replace(/[€$]/gu, "")],
    ["EUR in front", `EUR ${value}`],
    ["negative", `-${value}`],
    ["in brackets", `(${value})`],
    ["percent", `${value}%`],
    ["typed twice", `${value}${value}`],
    ...letters.map((_, at): [string, string] => [
      `character ${String(at + 1)} lost`,
      letters.toSpliced(at, 1).join(""),
    ]),
    ...letters.map((letter, at): [string, string] => [
      `character ${String(at + 1)} repeated`,
      letters.toSpliced(at, 0, letter).join(""),
    ]),
    ...letters
      .slice(1)
      .map((letter, at): [string, string] => [
        `characters ${String(at + 1)} and ${String(at + 2)} swapped`,
        letters.toSpliced(at, 2, letter, letters[at] ?? "").join(""),
      ]),
    ...letters.flatMap((letter, at): [string, string][] =>
      /\d/u.test(letter)
        ? [[`digit ${String(at + 1)} wrong`, letters.with(at, String((Number(letter) + 1) % 10)).join("")]]
        : [],
    ),
    ...(figure
      ? ([0.001, 0.01, 0.1, 10, 100, 1000, -1] as const).flatMap((times): [string, string][] => [
          [`times ${String(times)}`, String(Number((plain * times).toPrecision(12)))],
        ])
      : []),
    ...(figure
      ? ([
          ["rounded", plain.toFixed(0)],
          ["one decimal", plain.toFixed(1)],
          ["Italian form", plain.toLocaleString("de-DE", { minimumFractionDigits: 2 })],
          ["American form", plain.toLocaleString("en-US", { minimumFractionDigits: 2 })],
          ["scientific", plain.toExponential()],
          ["float noise", String(plain + 1e-11)],
        ] as [string, string][])
      : []),
  ];
}

function brokenCells(cell: RawCell): [string, Cell][] {
  if (cell.kind === "formula") return [];
  const forms = rewritten(cell.text);
  return [
    ["emptied", undefined],
    ["a formula", FORMULA],
    ["a date number", number("46081", "dd/mm/yyyy")],
    ["shown as hours", number(cell.text, "[h]:mm:ss")],
    ...forms.map(([mistake, value]): [string, Cell] => [`text, ${mistake}`, text(value)]),
    ...forms.flatMap(([mistake, value]): [string, Cell][] =>
      /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu.test(value) ? [[`number, ${mistake}`, number(value)]] : [],
    ),
  ];
}

const nameOf = (row: number, column: number): string => `${"ABCDEFGHIJKLMNOP"[column] ?? "?"}${String(row + 1)}`;
const sorted = (cells: readonly Cell[]): readonly Cell[] =>
  cells.toSorted((one, other) => key(one).localeCompare(key(other), "en", { numeric: true }));
const key = (cell: Cell): string => (cell === undefined || cell.kind === "formula" ? "" : cell.text);

function* moved(rows: Cells): Generator<readonly [string, Cells]> {
  const columns = Math.max(...rows.map((row) => row.length));
  for (const [at, row] of rows.entries()) {
    const line = `row ${String(at + 1)}`;
    yield [`${line} deleted`, rows.toSpliced(at, 1)];
    yield [`${line} emptied`, rows.with(at, [])];
    yield [`${line} twice`, rows.toSpliced(at, 0, row)];
    yield [`${line} again at the end`, [...rows, row]];
    yield [`a note above ${line}`, rows.toSpliced(at, 0, [undefined, text("my note")])];
    yield [
      `a sum above ${line}`,
      rows.toSpliced(at, 0, [...Array.from({ length: 12 }, () => undefined), number("99")]),
    ];
    for (let to = 0; to < rows.length; to++)
      if (to !== at) yield [`${line} moved to ${String(to + 1)}`, rows.toSpliced(at, 1).toSpliced(to, 0, row)];
    for (let end = at + 2; end <= rows.length; end++)
      yield [`rows ${String(at + 1)} to ${String(end)} deleted`, rows.toSpliced(at, end - at)];
    for (const [other, with_] of rows.entries())
      for (let column = 0; other > at && column < columns; column++)
        if (key(row[column]) !== key(with_[column]))
          yield [
            `${nameOf(at, column)} and ${nameOf(other, column)} exchanged`,
            rows.map((cells, index) =>
              index === at || index === other
                ? Array.from({ length: columns }, (_, each) =>
                    each === column ? (index === at ? with_ : row)[each] : cells[each],
                  )
                : cells,
            ),
          ];
  }
  for (let column = 0; column < columns; column++) {
    const name = `column ${nameOf(0, column).replace("1", "")}`;
    const wide = rows.map((row) => Array.from({ length: columns }, (_, at) => row[at]));
    yield [`${name} deleted`, wide.map((row) => row.toSpliced(column, 1))];
    yield [`a column before ${name}`, wide.map((row) => row.toSpliced(column, 0, undefined))];
    yield [`${name} emptied under its title`, wide.map((row, at) => (at > 1 ? row.with(column, undefined) : row))];
    for (let other = column + 1; other < columns; other++)
      yield [
        `${name} exchanged with ${nameOf(0, other).replace("1", "")}`,
        wide.map((row) => row.with(column, row[other]).with(other, row[column])),
      ];
    for (const [from, to] of [
      [2, rows.length],
      [4, 8],
      [6, 8],
    ] as const) {
      const cells = wide.slice(from, to).map((row) => row[column]);
      for (const [how, order] of [
        ["sorted alone", sorted(cells)],
        ["sorted backwards alone", sorted(cells).toReversed()],
        ["slid down by one", [cells.at(-1), ...cells.slice(0, -1)]],
        ["filled down", cells.map(() => cells[0])],
      ] as const)
        yield [
          `${name}, rows ${String(from + 1)} to ${String(to)} ${how}`,
          wide.map((row, at) => (at >= from && at < to ? row.with(column, order[at - from]) : row)),
        ];
    }
  }
  const [top = [], title = [], ...body] = rows;
  yield ["the whole sheet twice", [...rows, ...rows]];
  yield ["the list twice under one title", [...rows, ...body]];
  yield ["the title twice", [top, title, title, ...body]];
  yield ["two lists side by side", rows.map((row) => [...row, ...row])];
  yield ["rows sorted by name", [top, title, ...body.toSorted((a, b) => key(a[1]).localeCompare(key(b[1])))]];
  yield ["rows sorted by value", [top, title, ...body.toSorted((a, b) => Number(key(a[12])) - Number(key(b[12])))]];
  yield ["rows backwards", [top, title, ...body.toReversed()]];
}

/** Every sheet with one mistake in it. */
export function messySheets(sheet: RawSheet = cleanSheet()): MessySheet[] {
  const all: MessySheet[] = [];
  const add = (mistake: string, rows: Cells): void => {
    all.push({ mistake, sheet: { ...sheet, rows } });
  };
  for (const [row, cells] of sheet.rows.entries())
    for (const [column, cell] of cells.entries()) {
      if (cell === undefined) {
        add(`${nameOf(row, column)} filled with a figure`, sheet.rows.with(row, cells.with(column, number("77"))));
        add(`${nameOf(row, column)} filled with words`, sheet.rows.with(row, cells.with(column, text("my note"))));
      } else
        for (const [mistake, changed] of brokenCells(cell))
          add(`${nameOf(row, column)}: ${mistake}`, sheet.rows.with(row, cells.with(column, changed)));
    }
  for (const [mistake, rows] of moved(sheet.rows)) add(mistake, rows);
  return all;
}
