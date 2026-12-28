import type { JSX } from "preact";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { italianDecimal } from "../../../presentation/figures/italian-decimal";
import type { FoundMoney } from "./found-money";

/** What the file says about a fund's shares: how many and at what cost, or how many more or fewer than before. */
export function ShareWords(props: { readonly found: FoundMoney }): JSX.Element {
  const { move, shares, cost } = props.found;
  const hidden = usePrivacy();
  const shown = (figure: string, least = 0): string => (hidden ? MASK : italianDecimal(figure, least));
  return (
    <p class="hint share-words">
      {move?.kind === "more" ? (
        `${shown(move.shares)} more shares`
      ) : move?.kind === "fewer" ? (
        <>
          {shown(move.shares)} fewer shares
          {move.worth !== null && (
            <>
              , worth about <Amount cents={move.worth} /> at the statement's price
            </>
          )}
        </>
      ) : shares === null ? (
        "No share count for this day"
      ) : cost === null ? (
        `${shown(shares)} shares, no cost in euros in the file`
      ) : (
        `${shown(shares)} shares at an average cost of ${shown(cost, 2)}€`
      )}
    </p>
  );
}
