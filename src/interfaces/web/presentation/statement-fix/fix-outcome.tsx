import type { JSX } from "preact";
import { Card } from "../../shared/controls/cards/card";
import { Stratum } from "../../shared/controls/cards/stratum";
import { ShowWhen } from "../../shared/ui/show-when";
import { fundInvested } from "../cards/fund-invested";
import { Signed } from "../figures/signed-figures";
import { Amount } from "../privacy/privacy";
import type { FixFund } from "./corrections";

/** The saved figure, shown as "was" only where the change moves it. */
function was<Cents>(next: Cents | null | undefined, saved: Cents | null | undefined): Cents | undefined {
  return next === undefined || saved === null || saved === next ? undefined : saved;
}

/** What the fund's gain and money come to, today and once saved, from the app's own overview. */
export function FixOutcome(props: {
  /** Left out for a fund being added. */
  readonly saved: FixFund | undefined;
  /** Null while the change moves no figure, or does not yet make one. */
  readonly after: FixFund | null;
  /** Nothing of the fund is left once saved, so afterwards there are no figures for it. */
  readonly removed: boolean;
}): JSX.Element {
  const { saved, after, removed } = props;
  const shown = after ?? saved;
  const closed = shown?.status === "closed";
  const invested = fundInvested(closed, shown?.latest ?? null);
  // The same measure as the line's name, or a sale would seem to have changed it.
  const before = saved === undefined ? null : fundInvested(closed, saved.latest).cents;
  return (
    <Card look="deep" class="statement-fix-outcome">
      <Stratum step={0} holds="text">
        <span class="statement-fix-label">
          {after === null && !removed && saved !== undefined ? "Total gain now" : "Total gain after saving"}
        </span>
        <strong class="statement-fix-figure">
          {removed ? "Not listed" : <Signed cents={shown?.latest?.gain ?? null} />}
        </strong>
        <ShowWhen value={removed ? undefined : was(after?.latest?.gain, saved?.latest?.gain)}>
          {(figure) => (
            <span class="statement-fix-was">
              was <Signed cents={figure} />
            </span>
          )}
        </ShowWhen>
      </Stratum>
      <Stratum step={2} holds="text">
        <span class="statement-fix-line">
          <span>{invested.label}</span>
          <strong>
            <Amount cents={removed ? null : invested.cents} />
          </strong>
        </span>
        <ShowWhen value={removed || after === null ? undefined : was(invested.cents, before)}>
          {(figure) => (
            <span class="statement-fix-was">
              was <Amount cents={figure} />
            </span>
          )}
        </ShowWhen>
      </Stratum>
    </Card>
  );
}
