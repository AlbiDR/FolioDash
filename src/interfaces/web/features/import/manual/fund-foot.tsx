import type { JSX } from "preact";
import type { EuroCents } from "../../../../../core/values/money";
import { Signed } from "../../../presentation/figures/signed-figures";
import type { EntryPart } from "./held-fund";

/** The last line of a fund: what one share is worth, or what is still missing, and what the fund gained or lost. */
export function FundFoot(props: { readonly words: string; readonly result: EuroCents | null }): JSX.Element {
  return (
    <div class="manual-fund-foot">
      <span class="manual-fund-result">{props.words}</span>
      {props.result !== null && <Signed cents={props.result} />}
    </div>
  );
}

/** What every fund on the page is told by the step it stands in. */
export interface CardState {
  /** What to say is wrong with a part, once the step was refused for it. */
  readonly problem: (part: EntryPart) => string | undefined;
  /** The fund was taken out and is fading. */
  readonly leaving: boolean;
  /** "now", or the day the values are from when that is not today. */
  readonly when: string;
}

/** A fund that is worth nothing stays in the list, which is seldom what is meant. */
export const worthNothing = (text: string): boolean => /^0+(,0{1,2})?$/.test(text.trim());
