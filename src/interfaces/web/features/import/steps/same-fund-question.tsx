import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { Amount } from "../../../presentation/privacy/privacy";
import { LiveStatus } from "../../../shared/controls/live-status";
import { RadioChoices } from "../../../shared/controls/radio-choices";
import { SelectField } from "../../../shared/controls/select-field";
import { ShowWhen } from "../../../shared/ui/show-when";
import { type SameFund, TWO_FUNDS } from "./same-fund";

const MISSING = "Choose an answer to continue.";

/** Asks whether a fund typed by name is one the bank file lists under its ISIN. Asked before anything about money. */
export function SameFundQuestion(props: {
  readonly fund: SameFund;
  readonly refused: boolean;
  readonly locked: boolean;
  readonly onAnswer: (answer: string) => void;
}): JSX.Element {
  const { fund, locked, onAnswer } = props;
  const id = useId();
  const [only, ...others] = fund.candidates;
  const missing = props.refused && fund.answer === "";
  const chosen = others.length === 0 ? only : fund.candidates.find((item) => item.isin === fund.answer);
  const facts = (
    <dl class="facts stacked">
      <div>
        <dt>You typed: {fund.name}</dt>
        <dd>
          <Amount cents={fund.lastValue} />
        </dd>
      </div>
      {chosen !== undefined && (
        <div>
          <dt>
            In the file: {chosen.name}, {chosen.isin}
          </dt>
          <dd>
            <Amount cents={chosen.marketValue} />
          </dd>
        </div>
      )}
    </dl>
  );
  const why = `You typed ${fund.name} without an ISIN, so FolioDash cannot tell which fund of the bank file it is.`;
  if (only === undefined || others.length > 0)
    return (
      <div class="same-fund">
        <SelectField
          id={`${id}-same`}
          label={`Which fund in the file is ${fund.name}?`}
          hint={why}
          error={missing ? MISSING : undefined}
          value={fund.answer}
          disabled={locked}
          onChange={onAnswer}
        >
          <option value="" disabled>
            Choose a fund
          </option>
          {fund.candidates.map((item) => (
            <option key={item.isin} value={item.isin}>
              {item.name}
            </option>
          ))}
          <option value={TWO_FUNDS}>None of these</option>
        </SelectField>
        {facts}
      </div>
    );
  return (
    <fieldset
      class="choice same-fund"
      disabled={locked}
      aria-invalid={missing ? "true" : undefined}
      aria-describedby={missing ? `${id}-error` : undefined}
    >
      <legend>Is this the same fund?</legend>
      <p class="hint">{why}</p>
      {facts}
      <div class="radio-pair">
        <RadioChoices
          name={`${id}-same`}
          value={fund.answer}
          choices={[
            [only.isin, "Yes, the same fund"],
            [TWO_FUNDS, "No, they are two funds"],
          ]}
          onChoose={onAnswer}
        />
      </div>
      <ShowWhen value={missing}>
        <LiveStatus id={`${id}-error`} class="field-error" urgent>
          {MISSING}
        </LiveStatus>
      </ShowWhen>
    </fieldset>
  );
}
