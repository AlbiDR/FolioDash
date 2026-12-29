import type { JSX } from "preact";
import { FillBar } from "./fill-bar";

/**
 * The bar under "Saving…": how many of a run's statements are confirmed saved.
 *
 * @catalogue Messages and status
 * @instead a progress bar made by hand
 */
export function SaveProgress(props: { readonly saved: number; readonly total: number }): JSX.Element {
  const total = Math.max(1, props.total);
  return (
    <FillBar
      to={props.saved / total}
      role="progressbar"
      aria-label="Statements confirmed saved"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={props.saved}
    />
  );
}
