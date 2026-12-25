import type { JSX } from "preact";

const STEPS = ["Values", "Money in and out", "Saved"] as const;

/** 1 to 3 is the step being done. 4 means every step is done, which only a confirmed save says. */
export type Step = 1 | 2 | 3 | 4;

/** Where a way of adding statements stands: its step, and the name of the stage on screen, which changes more often. */
export interface StepPlace {
  readonly step: Step;
  readonly stage: string;
}

/** The three steps of adding a statement, whichever way in is used. Each is read out as current or as completed. */
export function StepTrail(props: { readonly step: Step; readonly hidden?: boolean }): JSX.Element {
  const { step } = props;
  return (
    <ol class="journey-steps" aria-label="Import process" hidden={props.hidden}>
      {STEPS.map((label, position) => {
        const number = position + 1;
        return (
          <li
            key={label}
            aria-current={step === number ? "step" : undefined}
            data-done={step > number ? "true" : undefined}
          >
            <span>0{number}</span> {label}
            {step > number && <span class="visually-hidden">, completed</span>}
          </li>
        );
      })}
    </ol>
  );
}
