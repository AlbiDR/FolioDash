import type { ComponentChildren, ComponentProps, JSX } from "preact";
import { useId, useState } from "preact/hooks";
import { ChangeCue } from "../ui/change-cue";
import { Icon } from "../ui/icons";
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
 * It only hands the files over. A screen reads them with readTextFile or fileBytesLater, below, and decides itself
 * what a refusal says.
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
    /** `box` is a field among fields, with the file's name. `button` is an action of its own, named by the label. `row` is an
     * offer across a sheet: what to drop there and what it does, with the label as its button. */
    readonly look?: "box" | "button" | "row";
    /** What a `row` offers, and the quiet line under it. */
    readonly title?: ComponentChildren;
    readonly words?: string;
    /** How much a `button` matters: the main action, unless a screen says it is a way back. */
    readonly level?: "primary" | "secondary";
  },
): JSX.Element {
  const { kind, multiple, disabled, onChoose, look = "box", level = "primary", title, words, ...field } = props;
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
    attributes: FieldControl | Pick<ComponentProps<"input">, "id" | "class" | "aria-labelledby" | "aria-describedby">,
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
        <label for={id} class={`button ${level} file-pick`} aria-disabled={disabled ? "true" : undefined}>
          {field.label}
        </label>
        {input({ id, class: "visually-hidden", "aria-describedby": field.describedBy })}
      </>
    );
  if (look === "row")
    return (
      <div class="file-box file-row">
        {input({ id, "aria-labelledby": `${id}-action`, "aria-describedby": field.describedBy })}
        <Icon name="import" size={24} current />
        <span class="file-row-words">
          <strong>{title}</strong>
          <span>{words}</span>
        </span>
        <span id={`${id}-action`} class="file-button" aria-hidden="true">
          {field.label}
        </span>
      </div>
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

/** What reading a chosen file gave: its content, or why there is none. */
export type FileRead<T> =
  { readonly ok: true; readonly content: T } | { readonly ok: false; readonly problem: "too-large" | "unreadable" };

/**
 * Reads a chosen file as text, refusing one over `maxBytes` before anything is read, so a wrong choice cannot stall
 * the page. A file that cannot be read gives a problem instead of an exception; the screen's own words say which.
 *
 * @catalogue Fields and choices
 * @instead `file.text()`, or a size check of the screen's own
 */
export async function readTextFile(file: File, maxBytes?: number): Promise<FileRead<string>> {
  if (maxBytes !== undefined && file.size > maxBytes) return { ok: false, problem: "too-large" };
  try {
    return { ok: true, content: await file.text() };
  } catch {
    return { ok: false, problem: "unreadable" };
  }
}

/**
 * A chosen file as the import reads it: its name, size and date at once, and its bytes only when asked, so a file
 * that is refused for its name or size is never read.
 *
 * @catalogue Fields and choices
 * @instead `new Uint8Array(await file.arrayBuffer())` written beside the file's name and size
 */
export function fileBytesLater(file: File): {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number;
  read(): Promise<Uint8Array>;
} {
  return {
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
