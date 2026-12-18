import type { ComponentChildren, ComponentProps, JSX } from "preact";
import { Icon } from "../ui/icons";
import { Field } from "./field";

/**
 * The one field a person picks from a list in: a Field around a native select, with our own box and chevron, so it looks
 * the same in every browser. The list that opens stays the system's own. The options are the caller's `<option>`s.
 *
 * @catalogue Fields and choices
 * @instead a bare `<select>`
 */
export function SelectField(
  props: Omit<ComponentProps<typeof Field>, "children" | "edge"> & {
    readonly value: string | undefined;
    readonly onChange: (value: string) => void;
    readonly disabled?: boolean | undefined;
    /** A decorative sign inside the box, before the value. The screen places it and makes room for it. */
    readonly mark?: ComponentChildren;
    readonly children: ComponentChildren;
  },
): JSX.Element {
  const { value, onChange, disabled, mark, children, ...field } = props;
  return (
    <Field {...field} edge="box">
      {(control) => (
        <span class="select-box">
          {mark}
          <select
            {...control}
            value={value}
            disabled={disabled}
            onChange={(event) => {
              onChange(event.currentTarget.value);
            }}
          >
            {children}
          </select>
          <Icon name="chevron" size={16} />
        </span>
      )}
    </Field>
  );
}
