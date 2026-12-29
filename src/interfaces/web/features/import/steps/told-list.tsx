import type { ComponentChildren, JSX } from "preact";
import { Fragment } from "preact";
import type { EuroCents } from "../../../../../core/values/money";
import { Signed } from "../../../presentation/figures/signed-figures";

/** What the step before a save says of each fund: its name, what it gained or lost itself, and what happened in it. */
export function ToldList(props: {
  readonly rows: readonly {
    readonly id: string;
    readonly name: string;
    /** The fund a name goes on from in the step before (traveling-names.ts). */
    readonly travels?: string | undefined;
    readonly result: EuroCents | null;
    readonly parts: readonly ComponentChildren[];
  }[];
  readonly none: string;
}): JSX.Element {
  return (
    <section class="told" aria-labelledby="told-funds">
      <h4 id="told-funds">What changed</h4>
      {props.rows.length === 0 ? (
        <p class="hint">{props.none}</p>
      ) : (
        <ul>
          {props.rows.map((row) => (
            <li key={row.id}>
              <span class="told-fund">
                <strong data-travels={row.travels}>{row.name}</strong>
                {row.result !== null && <Signed cents={row.result} />}
              </span>
              <span class="hint">
                {row.parts.map((part, index) => (
                  <Fragment key={index}>
                    {index > 0 && ". "}
                    {part}
                  </Fragment>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
