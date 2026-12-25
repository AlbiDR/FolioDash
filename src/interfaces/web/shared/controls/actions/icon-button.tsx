import type { ComponentProps, JSX } from "preact";
import { Button } from "./button";

/**
 * A button that shows an icon and no words. Its `label` is what it does, spoken by a screen reader, so an icon alone
 * never leaves anyone guessing. The icon is its child.
 *
 * @catalogue Actions
 * @instead a button holding only an icon, or a name hidden inside one
 */
export function IconButton({
  label,
  class: own,
  ...attributes
}: Omit<ComponentProps<typeof Button>, "aria-label" | "level"> & {
  /** What pressing it does, such as "Previous week". */
  readonly label: string;
}): JSX.Element {
  return (
    <Button
      {...attributes}
      level="bare"
      class={own === undefined ? "icon-button" : `icon-button ${own}`}
      aria-label={label}
    />
  );
}
