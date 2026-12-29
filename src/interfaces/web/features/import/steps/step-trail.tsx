import type { JSX } from "preact";

/** The steps of each way of adding a statement. A bank file brings the values, so its one question comes after them. */
const STEPS = {
  file: ["Values", "Bought and sold", "Check", "Saved"],
  list: ["Values", "Bought and sold", "Check", "Saved"],
  hand: ["Funds", "Values", "Check", "Saved"],
} as const;

export type StepWay = keyof typeof STEPS;

/** The step being done, from 1. One past the last means every step is done, which only a confirmed save says. */
export type Step = 1 | 2 | 3 | 4 | 5;
export const LAST_STEP = { file: 4, list: 4, hand: 4 } as const satisfies Record<StepWay, Step>;
export const ALL_DONE = { file: 5, list: 5, hand: 5 } as const satisfies Record<StepWay, Step>;

/** Where a way of adding statements stands: its step, and the name of the stage on screen, which changes more often. */
export interface StepPlace {
  readonly step: Step;
  readonly stage: string;
}

/** The steps of adding a statement. Each is read out as current or as completed. */
export function StepTrail(props: { readonly step: Step; readonly way: StepWay }): JSX.Element {
  const { step } = props;
  return (
    <ol class="journey-steps" aria-label="Import process">
      {STEPS[props.way].map((label, position) => {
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
