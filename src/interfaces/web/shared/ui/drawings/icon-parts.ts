import { DRAWINGS as CONTROL_DRAWINGS } from "./icon-drawings";
import { LARGE_DRAWINGS } from "./large-drawings";

/** Every icon the app shows. */
export const DRAWINGS = { ...CONTROL_DRAWINGS, ...LARGE_DRAWINGS } as const;

type IconName = keyof typeof DRAWINGS;

/** An icon at a size it is drawn at: each size has its own drawing, so a size that was never drawn is a type error. */
export type IconDrawing = {
  [N in IconName]: {
    [S in keyof (typeof DRAWINGS)[N]]: { readonly name: N; readonly size: S };
  }[keyof (typeof DRAWINGS)[N]];
}[IconName];

export interface Part {
  readonly d: string;
  /** Where the part turns and grows from, in the drawing's own units. */
  readonly pivot: string;
  /** Drawn only in the solid drawing ("current") or only in the line drawing ("rest"); otherwise in both. */
  readonly only?: "current" | "rest";
  readonly fillRule?: "evenodd";
  /** The line the part covers, for the parts that draw themselves on. */
  readonly line?: { readonly d: string; readonly width: number };
}

/** The named parts of an icon in the order they are painted: those of its solid drawing, or those of its line drawing. */
export function iconParts(icon: IconDrawing, solid: boolean): readonly (readonly [string, Part])[] {
  const other = solid ? "rest" : "current";
  const sizes: Partial<Record<number, Readonly<Record<string, Part>>>> = DRAWINGS[icon.name];
  return Object.entries(sizes[icon.size] ?? {}).filter(([, part]) => part.only !== other);
}

/** The icons that fill: those of the screens, whose solid drawing says where you are. */
export type FillingName = "portfolio" | "reports" | "expenses" | "activity" | "import" | "connection";

/** The lines a solid drawing grows out of, and how far it has to grow until all of it is there, in the drawing's units. */
const GROWS: Readonly<Record<FillingName, { readonly from: readonly string[]; readonly reach: number }>> = {
  portfolio: { from: ["trend"], reach: 6.5 },
  expenses: { from: ["paper"], reach: 6 },
  activity: { from: ["node-1", "row-1", "node-2", "row-2", "node-3", "row-3"], reach: 3 },
  import: { from: ["page"], reach: 4.5 },
  reports: { from: ["page"], reach: 6 },
  connection: { from: ["link-a", "link-b", "bar"], reach: 2.75 },
};

type Named = readonly (readonly [string, Part])[];

/** Both drawings of an icon in one, taken apart by what each part does while the solid drawing grows out of the lines. */
export interface FillingDrawing {
  readonly lines: Named;
  /** What the solid drawing adds, without the lines that are cut out of it. */
  readonly solid: Named;
  /** The lines the solid drawing shows as cuts, each under its line's name. */
  readonly cuts: Named;
  readonly from: Named;
  readonly reach: number;
}

export function fillingDrawing(name: FillingName): FillingDrawing {
  const parts: Named = Object.entries(DRAWINGS[name][24]);
  const lines = parts.filter(([, part]) => part.only !== "current");
  const added = parts.filter(([, part]) => part.only === "current");
  const { from, reach } = GROWS[name];
  // A line that the solid drawing leaves out and does not grow from is cut out of its plate: the plate's outline comes
  // first, and then one hole for each such line, in the same order (design/system/icons.mjs).
  const written = lines.filter(([line, part]) => part.only === "rest" && !from.includes(line));
  const holes = written.length === 0 ? [] : (added[0]?.[1].d.split(/ (?=M)/) ?? []);
  return {
    lines,
    solid: added.map(([id, part]) => [id, holes[0] === undefined ? part : { ...part, d: holes[0] }]),
    cuts: written.map(([line, part], index) => [line, { ...part, d: holes[index + 1] ?? "" }]),
    from: lines.filter(([line]) => from.includes(line)),
    reach,
  };
}
