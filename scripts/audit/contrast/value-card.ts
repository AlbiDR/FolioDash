// The accessibility audit's guard against measuring nothing. The value card stands on a gradient, where axe judges no
// word, so its words are the ones the contrast probe (measure-words.ts) is there for. Pure, so the tests run it in Node.

import { DEMO_REPORT } from "../../lib/demo-page.ts";

/** The screens that lead with a value card. */
const LEADS: Readonly<Record<string, string>> = { overview: "Portfolio", [DEMO_REPORT]: "A report" };

/** What one screen, in one theme, did with the words on its value cards. */
export interface ValueCards {
  readonly cards: number;
  /** Cards with a picture or a gradient of their own behind their words. */
  readonly withPicture: number;
  /** Words on them that axe judged itself, pass or fail. */
  readonly judged: number;
  /** Words on them that the probe measured, or tried to. */
  readonly measured: number;
}

/** Why the words on the value card were not looked at, or null when they were. */
export function valueCardFault(route: string, { cards, withPicture, judged, measured }: ValueCards): string | null {
  const screen = LEADS[route];
  if (cards === 0)
    return screen === undefined ? null : `${screen} shows no value card, so none of its words was measured`;
  if (withPicture > 0 && measured === 0)
    return "the value card has a gradient, where axe judges no word, and none of its words was measured";
  if (judged + measured === 0) return "neither axe nor the contrast probe looked at a word on the value card";
  return null;
}
