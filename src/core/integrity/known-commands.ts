import { canonicalJson } from "./canonical-json";

/**
 * Whether two commands are the same command: equal once canonicalized, so key order does not matter. This is the one
 * rule for every check that a save identifier still carries the content it was first saved with.
 */
export function sameCommand<T extends { readonly id: string }>(left: T, right: T): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

/**
 * Whether a history still holds every command already known, each unchanged. Later legitimate additions are allowed,
 * so they never make an acknowledged command uncertain; a missing or altered command is not.
 */
export function holdsEveryCommand<T extends { readonly id: string }>(
  history: readonly T[],
  known: readonly T[],
): boolean {
  const byId = new Map(history.map((command) => [command.id, command]));
  return known.every((command) => {
    const held = byId.get(command.id);
    return held !== undefined && sameCommand(held, command);
  });
}
