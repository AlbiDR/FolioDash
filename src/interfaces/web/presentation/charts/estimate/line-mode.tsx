import "./line-mode.css";

/** How a value line crosses the days between statements: filled with an illustration, or joining recorded values only. */
export type LineMode = "filled" | "recorded";

export const LINE_MODES: readonly LineMode[] = ["filled", "recorded"];

export const LINE_MODE_OPTIONS: readonly { readonly id: LineMode; readonly label: string }[] = [
  { id: "filled", label: "Filled" },
  { id: "recorded", label: "Recorded" },
];
