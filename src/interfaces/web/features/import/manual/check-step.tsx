import type { ComponentProps, JSX } from "preact";
import { StatementCheck } from "../steps/statement-check";
import type { ManualOutcome } from "./manual-path";
import { OddShares, SameFunds, ToldFunds } from "./told-funds";

type Shared = Omit<ComponentProps<typeof StatementCheck>, "request" | "state" | "children">;

/** The third step: what was typed, as one result. */
export function CheckStep(
  props: Shared & { readonly outcome: Extract<ManualOutcome, { readonly ok: true }> },
): JSX.Element {
  const { outcome, ...shared } = props;
  return (
    <StatementCheck {...shared} request={outcome.request} state={outcome.state}>
      <OddShares funds={outcome.funds} />
      <ToldFunds funds={outcome.funds} />
      <SameFunds funds={outcome.funds} />
    </StatementCheck>
  );
}
