import type { JSX } from "preact";

/**
 * Said wherever money since the last statement is asked for. Someone who left an amount out of an earlier statement would
 * otherwise add it here as new money, which counts it a second time.
 */
export function EarlierMistake(): JSX.Element {
  return (
    <p class="hint">
      To fix an amount you entered wrong before, do not add it here. Replace that statement under Saved statements.
    </p>
  );
}
