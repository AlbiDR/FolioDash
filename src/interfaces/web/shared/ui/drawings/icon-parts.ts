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
  /** Laid over a hole in the solid drawing while that hole is still being cut. Only motion draws it. */
  readonly cover?: true;
}

/** The named parts of an icon in the order they are painted: those of its solid drawing, or those of its line drawing. */
export function iconParts(icon: IconDrawing, solid: boolean): readonly (readonly [string, Part])[] {
  const other = solid ? "rest" : "current";
  const sizes: Partial<Record<number, Readonly<Record<string, Part>>>> = DRAWINGS[icon.name];
  return Object.entries(sizes[icon.size] ?? {}).filter(([, part]) => part.only !== other);
}
