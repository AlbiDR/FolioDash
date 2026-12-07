import { canonicalJson } from "./canonical-json";

/**
 * Whether a history still holds every command already known, each unchanged. Later legitimate additions are allowed,
 * so they never make an acknowledged command uncertain; a missing or altered command is not.
 */
export function holdsEveryCommand<T extends { readonly id: string }>(
  history: readonly T[],
  known: readonly T[],
): boolean {
  const byId = new Map(history.map((command) => [command.id, canonicalJson(command)]));
  return known.every((command) => byId.get(command.id) === canonicalJson(command));
}
