import type { ComponentChildren, JSX } from "preact";
import { useState } from "preact/hooks";
import { looksLikeKey } from "../../../../../applications/prices/price-model";
import { ButtonLink } from "../../../shared/controls/actions/button-link";
import { Field } from "../../../shared/controls/field";
import { PendingButton } from "../../../shared/controls/pending-button";
import { Icon } from "../../../shared/ui/icons";
import { PricePromise } from "./price-promise";
import { KEY_SERVICE, NOT_A_KEY, PRICE_FACTS } from "./prices-text";

/** One of the steps: its number, which becomes a tick once the step is behind the person. */
function KeyStep(props: {
  readonly number: number;
  readonly done?: boolean;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <li class="key-step" data-done={props.done === true ? "true" : undefined}>
      <span class="key-step-number" aria-hidden="true">
        {props.done === true ? <Icon name="check" size={16} /> : props.number}
      </span>
      <div class="key-step-body">{props.children}</div>
    </li>
  );
}

/**
 * How a person turns market prices on: what they get, where the free key comes from, and the one field for it. The key is
 * shown while it is typed, so a wrong copy can be seen, and is never shown again.
 */
export function KeySteps(props: {
  /** With everything a person may want to know before deciding, in place of the short line at the foot. */
  readonly explained: boolean;
  readonly working: boolean;
  readonly disabled: boolean;
  readonly onKey: (key: string) => void;
}): JSX.Element {
  const [text, setText] = useState("");
  // Judged once the person has finished with the field, never under their fingers.
  const [judged, setJudged] = useState(false);
  const typed = text.trim();
  const usable = looksLikeKey(typed);
  return (
    <form
      class="key-steps"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setJudged(true);
        if (usable && !props.disabled) props.onKey(typed);
      }}
    >
      <PricePromise />
      <div class="price-words">
        <h3>See every day in between</h3>
        <p class="hint">Real published prices, for free. Your statements never change.</p>
      </div>
      {props.explained && (
        <dl class="facts prose">
          {PRICE_FACTS.map(({ about, answer }) => (
            <div key={about}>
              <dt>{about}</dt>
              <dd>{answer}</dd>
            </div>
          ))}
        </dl>
      )}
      <ol>
        <KeyStep number={1} done={usable}>
          <div class="price-words">
            <h4>Get your free key</h4>
            <p class="hint">{KEY_SERVICE.name}, a price service, gives you one when you sign up.</p>
          </div>
          <ButtonLink href={KEY_SERVICE.href} outside>
            Open {KEY_SERVICE.name}
          </ButtonLink>
        </KeyStep>
        <KeyStep number={2}>
          <Field label="Paste it here" error={judged && typed !== "" && !usable ? NOT_A_KEY : undefined}>
            {(control) => (
              <input
                {...control}
                type="text"
                name="market-price-key"
                autoComplete="off"
                autoCapitalize="off"
                spellcheck={false}
                disabled={props.disabled}
                value={text}
                onInput={(event) => {
                  setText(event.currentTarget.value);
                  setJudged(false);
                }}
                onBlur={() => {
                  setJudged(true);
                }}
              />
            )}
          </Field>
        </KeyStep>
      </ol>
      <PendingButton
        type="submit"
        level="primary"
        busy={props.working}
        label="Turn on market prices"
        busyLabel="Checking your key…"
        disabled={props.disabled || typed === ""}
      />
      {!props.explained && (
        <p class="hint">
          Your key is kept in your own Google Drive. {KEY_SERVICE.name} sees it and which funds you hold, never how
          much.
        </p>
      )}
    </form>
  );
}
