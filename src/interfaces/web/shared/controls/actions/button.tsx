import type { ComponentProps, JSX } from "preact";

/** How much an action matters. Left out, it is the ordinary button: any action that is not the main one. */
export type ButtonLevel =
  /** Filled: the one main action of a group. */
  | "primary"
  /** Words only: a minor action that can be undone. */
  | "quiet";

const LEVEL_CLASS: Readonly<Record<ButtonLevel, string>> = { primary: "primary", quiet: "quiet-action" };

/**
 * Every button in the app. It is the only file that writes the `<button>` element, so a change to how buttons look or
 * answer is made once. It never submits a form unless given `type="submit"`.
 *
 * A part with a shape of its own (a row that opens, a period tab, a status chip) names it with `class`, and is a
 * component itself.
 *
 * @catalogue Actions
 * @instead a `<button>` written by hand
 */
export function Button({
  level,
  class: own,
  type = "button",
  ...attributes
}: Omit<ComponentProps<"button">, "class" | "className"> & {
  readonly level?: ButtonLevel | undefined;
  readonly class?: string | undefined;
}): JSX.Element {
  const names = [level === undefined ? undefined : LEVEL_CLASS[level], own].filter(Boolean).join(" ");
  return <button {...attributes} type={type} class={names === "" ? undefined : names} />;
}
