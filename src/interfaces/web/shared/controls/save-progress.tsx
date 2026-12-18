import type { JSX } from "preact";

/**
 * The bar under "Saving…": how many of a run's statements are confirmed saved. Its width is the `--completion`
 * fraction, which shared/ui/motion/layers.css draws and animates.
 *
 * @catalogue Messages and status
 * @instead a progress bar made by hand
 */
export function SaveProgress(props: { readonly saved: number; readonly total: number }): JSX.Element {
  const total = Math.max(1, props.total);
  return (
    <div
      class="history-progress"
      role="progressbar"
      aria-label="Statements confirmed saved"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={props.saved}
      style={{ "--completion": `${String((props.saved / total) * 100)}%` }}
    />
  );
}
