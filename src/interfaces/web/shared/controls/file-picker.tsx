import type { ComponentProps, JSX } from "preact";
import { useId, useState } from "preact/hooks";
import { ChangeCue } from "../ui/change-cue";
import { Field, type FieldControl } from "./field";

const ACCEPT = {
  excel: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  json: ".json,application/json",
} as const;

/**
 * The one way a person gives the app a file. The browser's own control does the work, so its keys, its window and
 * dropping a file on it stay. It is emptied after every choice, or choosing the same file again, once corrected, would
 * do nothing; the name of the last file is therefore ours to show.
 *
 * It only hands the files over. Reading and refusing them is the screen's.
 *
 * @catalogue Fields and choices
 * @instead a bare `<input type="file">`
 */
export function FilePicker(
  props: Omit<ComponentProps<typeof Field>, "children" | "edge"> & {
    readonly kind: keyof typeof ACCEPT;
    readonly multiple?: boolean;
    readonly disabled: boolean;
    /** Never called without a file. */
    readonly onChoose: (files: readonly [File, ...File[]]) => void;
    /** `box` is a field among fields, with the file's name. `button` is an action of its own, named by the label. */
    readonly look?: "box" | "button";
  },
): JSX.Element {
  const { kind, multiple, disabled, onChoose, look = "box", ...field } = props;
  const ownId = useId();
  const id = field.id ?? ownId;
  const [chosen, setChosen] = useState("");

  function take(input: HTMLInputElement): void {
    const [first, ...rest] = Array.from(input.files ?? []);
    input.value = "";
    // Closing the window without a file changes nothing.
    if (first === undefined) return;
    setChosen(rest.length === 0 ? first.name : `${String(rest.length + 1)} files`);
    onChoose([first, ...rest]);
  }
  const input = (
    attributes: FieldControl | Pick<ComponentProps<"input">, "id" | "class" | "aria-describedby">,
  ): JSX.Element => (
    <input
      {...attributes}
      type="file"
      accept={ACCEPT[kind]}
      multiple={multiple}
      disabled={disabled}
      onChange={(event) => {
        take(event.currentTarget);
      }}
    />
  );
  if (look === "button")
    return (
      <>
        <label for={id} class="button primary file-pick" aria-disabled={disabled ? "true" : undefined}>
          {field.label}
        </label>
        {input({ id, class: "visually-hidden", "aria-describedby": field.describedBy })}
      </>
    );
  const nameId = `${id}-chosen`;
  return (
    <Field {...field} id={id} edge="box" describedBy={[field.describedBy, nameId].filter(Boolean).join(" ")}>
      {(control) => (
        <span class="file-box">
          {input(control)}
          <span class="file-button" aria-hidden="true">
            Choose file
          </span>
          <span id={nameId} class="file-name" data-chosen={chosen !== ""}>
            <ChangeCue value={chosen}>{chosen === "" ? "No file chosen" : chosen}</ChangeCue>
          </span>
        </span>
      )}
    </Field>
  );
}
