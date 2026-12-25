import type { ComponentProps, JSX } from "preact";

/** How much an action matters. Left out, it is the ordinary button: any action that is not the main one. */
export type ButtonLevel =
  /** Blue: the one main action of a group. */
  | "primary"
  /** Raised and neutral: any other action. */
  | "secondary"
  /** Words only, like a link: a minor action that can be undone. */
  | "quiet"
  /** No look at all: a row, a tab or a chip that draws its own. */
  | "bare";

const LEVEL_CLASS: Readonly<Record<ButtonLevel, string | undefined>> = {
  primary: "primary",
  secondary: "secondary",
  quiet: "quiet-action",
  bare: undefined,
};

/**
 * Every button in the app. It is the only file that writes the `<button>` element, so a change to how buttons look or
 * answer is made once. It never submits a form unless given `type="submit"`.
 *
 * A part with a shape of its own (a row that opens, a period tab, a status chip) is `bare`, names its shape with
 * `class`, and is a component itself.
 *
 * @catalogue Actions
 * @instead a `<button>` written by hand
 */
export function Button({
  level = "secondary",
  class: own,
  type = "button",
  ...attributes
}: Omit<ComponentProps<"button">, "class" | "className"> & {
  readonly level?: ButtonLevel | undefined;
  readonly class?: string | undefined;
}): JSX.Element {
  const names = [LEVEL_CLASS[level], own].filter(Boolean).join(" ");
  return <button {...attributes} type={type} class={names === "" ? undefined : names} />;
}
