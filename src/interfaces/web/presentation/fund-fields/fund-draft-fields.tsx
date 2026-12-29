import type { JSX } from "preact";
import { Field } from "../../shared/controls/field";

/** How one box is marked after a refused attempt: wrong, and where the screen says why. */
export interface DraftMark {
  readonly invalid?: boolean;
  readonly describedBy?: string;
  /** The mistake itself, where it is said right under the box. */
  readonly error?: string | undefined;
}

/**
 * The name and ISIN of a fund typed in by hand, as typed values and earlier history both ask for them. The ISIN is a
 * code, not a word, and may be left empty: the phone keyboard writes capitals and neither corrects, completes nor underlines it, and it is
 * kept in capitals as it is typed. The value is the screen's own, since what it means differs: today's value, or the
 * value on an earlier date.
 *
 * @catalogue Fields and choices
 * @instead name and ISIN boxes written for one screen
 */
export function FundDraftFields(props: {
  readonly ids: { readonly name: string; readonly isin: string };
  readonly name: string;
  readonly isin: string;
  /** What to say of the ISIN, where a screen has more to say than what it is. */
  readonly isinHint?: string;
  readonly marks: { readonly name: DraftMark; readonly isin: DraftMark };
  /** The fund was taken out and is fading. An empty name in it must not stop the form from going on. */
  readonly leaving: boolean;
  readonly onChange: (part: "name" | "isin", value: string) => void;
}): JSX.Element {
  const { ids, marks, onChange } = props;
  return (
    <>
      <Field id={ids.name} label="Fund name" {...marks.name}>
        {(control) => (
          <input
            {...control}
            required={!props.leaving}
            value={props.name}
            onInput={(event) => {
              onChange("name", event.currentTarget.value);
            }}
          />
        )}
      </Field>
      <Field
        id={ids.isin}
        label="ISIN"
        hint={props.isinHint ?? "Optional: the fund's 12-character code, if it has one"}
        {...marks.isin}
      >
        {(control) => (
          <input
            {...control}
            autoComplete="off"
            autoCapitalize="characters"
            // Chrome and Safari read autocorrect as an on or off switch, so the word "off" would turn it on.
            {...({ autocorrect: false } as object)}
            spellcheck={false}
            value={props.isin}
            onInput={(event) => {
              onChange("isin", event.currentTarget.value.toUpperCase());
            }}
          />
        )}
      </Field>
    </>
  );
}
