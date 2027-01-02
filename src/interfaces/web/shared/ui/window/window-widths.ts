/** One width at which the frame of the page changes, as the two media queries that meet there. */
interface WindowWidth {
  /** Up to and including the narrower side. */
  readonly upTo: string;
  /** The wider side, from where the narrower one ends. */
  readonly from: string;
}

/**
 * Every window width the interface may answer to, by name (docs/design/ui-system.md, UI-40). A stylesheet writes the same
 * query out, because a media query cannot read a variable, and `npm run verify:style` refuses any other. A part inside the
 * page asks for its own width instead: a page or a long list with `useRoom`, a small part with `@container`.
 *
 * @catalogue Behaviour
 * @instead a window width written out in a script
 */
export const WINDOW_WIDTHS = {
  /** The narrowest phones, 368px. */
  smallPhone: { upTo: "(max-width: 23rem)", from: "(min-width: 23.001rem)" },
  /** A phone held upright, 480px. */
  uprightPhone: { upTo: "(max-width: 30rem)", from: "(min-width: 30.001rem)" },
  /** A phone on its side, 640px: controls that share a row above it take the whole width. */
  widePhone: { upTo: "(max-width: 40rem)", from: "(min-width: 40.001rem)" },
  /** The phone layout, 760px. */
  phone: { upTo: "(max-width: 47.5rem)", from: "(min-width: 47.501rem)" },
  /** The sidebar takes the place of the bottom bar, 1024px. */
  sidebar: { upTo: "(max-width: 63.999rem)", from: "(min-width: 64rem)" },
  /** Two columns inside a page, 1120px. */
  twoColumns: { upTo: "(max-width: 69.999rem)", from: "(min-width: 70rem)" },
  /** Cards share a row in thirds, 1180px. */
  thirds: { upTo: "(max-width: 73.75rem)", from: "(min-width: 73.751rem)" },
} as const satisfies Readonly<Record<string, WindowWidth>>;
