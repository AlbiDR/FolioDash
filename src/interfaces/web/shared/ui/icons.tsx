import type { JSX } from "preact";

export type IconName =
  | "overview"
  | "expenses"
  | "activity"
  | "import"
  | "history"
  | "connection"
  | "chevron"
  | "back"
  | "eye"
  | "eye-off"
  | "sidebar"
  | "refresh"
  | "reset"
  | "check"
  | "close"
  | "copy"
  | "trash"
  | "alert";

/** Each icon is a few parts so its pieces can move on their own (see motion/state-icons.css). Order is the contract. */
const PARTS: Readonly<Record<IconName, readonly string[]>> = {
  activity: ["M9 6.5h11M9 12h11M9 17.5h11", "M4.5 6.5h.01", "M4.5 12h.01", "M4.5 17.5h.01"],
  expenses: ["M7 3h10a2 2 0 0 1 2 2v16l-3-2-4 2-4-2-3 2V5a2 2 0 0 1 2-2", "M8 8h8", "M8 12h5"],
  overview: ["M4 5v14h16", "M7 15l4-4 3 3 5-6"],
  import: ["M12 4v10m-4-4 4 4 4-4", "M5 19h14"],
  history: ["M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0", "M12 8v4l3 2"],
  connection: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1",
    "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  chevron: ["M9 6l6 6-6 6"],
  back: ["M15 6l-6 6 6 6"],
  sidebar: [
    "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6",
    "M9 4v16",
    "M15.5 9.5 13 12l2.5 2.5",
  ],
  /* Get the latest: two arrows chasing each other clockwise round a cycle, so it never reads as the reset's single arc.
   * Parts in drawing order: the upper arc, its head, the lower arc, its head (state-navigation.css draws them in pairs). */
  refresh: [
    "M4.5 12a7.5 7.5 0 0 1 12.9-5.2l2.1 2.2",
    "M19.5 4.5V9H15",
    "M19.5 12a7.5 7.5 0 0 1-12.9 5.2L4.5 15",
    "M4.5 19.5V15H9",
  ],
  /* Back to the default view: one arc turning back counter-clockwise to where it began. */
  reset: ["M4.5 12a7.5 7.5 0 1 0 2.2-5.3", "M4.5 4.5v4.8h4.8"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  copy: [
    "M9 9a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z",
    "M15 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1",
  ],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v6M14 11v6"],
  alert: ["M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0", "M12 7.5v5", "M12 16.5h.01"],
  eye: ["M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12", "M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"],
  "eye-off": [
    "M10.6 6a9.4 9.4 0 0 1 1.4-.1c6.4 0 10 6.1 10 6.1a17 17 0 0 1-3.2 3.9M6.5 7.2A16.6 16.6 0 0 0 2 12s3.6 6.5 10 6.5c1.5 0 2.8-.3 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2",
    "M3 3l18 18",
  ],
};

/**
 * A small outline icon that takes its colour from the text. Decorative: the label beside it carries the meaning.
 *
 * @catalogue Layout and navigation
 * @instead an SVG icon copied into a component
 */
export function Icon(props: { readonly name: IconName; readonly size?: number }): JSX.Element {
  const size = props.size ?? 24;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      data-icon={props.name}
    >
      {PARTS[props.name].map((d, index) => (
        <path key={d} class="icon-part" style={`--part: ${String(index)}`} d={d} pathLength="1" />
      ))}
    </svg>
  );
}
