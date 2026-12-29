import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { parseFundId } from "../../../../core/values/isin";
import { Button } from "../../shared/controls/actions/button";
import { AmountField, isUnusableAmount } from "../amount-field";
import { FundDraftFields } from "../fund-fields/fund-draft-fields";
import type { AddedFund } from "./fix-draft";

/** The characters of a whole ISIN: before that many are typed, or the box is left, it is only unfinished. */
const ISIN_LENGTH = 12;

export const wrongAmount = (text: string): string | undefined =>
  text.trim() !== "" && isUnusableAmount(text) ? "Enter an amount like 1250,00" : undefined;

/** A fund the statement missed: what it is called, what was paid and what it was worth that day. */
export function FixAdded(props: {
  readonly added: AddedFund;
  /** The first statement holds what had been paid in by then. */
  readonly opening: boolean;
  readonly saving: boolean;
  readonly onChange: (next: AddedFund) => void;
  readonly onDrop: () => void;
}): JSX.Element {
  const { added, saving, onChange } = props;
  // Come back to after another fund, a typed code has been left already.
  const [left, setLeft] = useState(added.isin.trim() !== "");
  const isin = added.isin.trim();
  const wrongIsin = isin !== "" && (left || isin.length >= ISIN_LENGTH) && parseFundId(isin) === null;
  return (
    <>
      <div
        class="statement-fix-pair"
        onFocusOut={(event) => {
          if ((event.target as HTMLElement).id === "fix-new-isin") setLeft(true);
        }}
      >
        <FundDraftFields
          ids={{ name: "fix-new-name", isin: "fix-new-isin" }}
          name={added.name}
          isin={added.isin}
          isinHint="Optional"
          marks={{
            name: {},
            isin: { error: wrongIsin ? "Not a valid ISIN. Check it, or leave it empty." : undefined },
          }}
          leaving={false}
          onChange={(part, next) => {
            onChange({ ...added, [part]: next });
          }}
        />
      </div>
      <div class="statement-fix-pair">
        <AmountField
          id="fix-new-paid"
          label={props.opening ? "Paid in so far" : "You paid"}
          currency="sign"
          value={added.paid}
          disabled={saving}
          onInput={(paid) => {
            onChange({ ...added, paid });
          }}
          error={wrongAmount(added.paid)}
        />
        <AmountField
          id="fix-new-value"
          label="Value that day"
          currency="sign"
          value={added.value}
          disabled={saving}
          onInput={(value) => {
            onChange({ ...added, value });
          }}
          error={wrongAmount(added.value)}
        />
      </div>
      <div class="statement-fix-choices">
        <Button disabled={saving} onClick={props.onDrop}>
          Don't add it
        </Button>
      </div>
    </>
  );
}
