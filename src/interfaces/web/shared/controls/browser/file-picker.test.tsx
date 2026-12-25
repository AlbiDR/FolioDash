import "preact/compat";
import { render, type ComponentProps } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/choices-and-files.css";
import "../../ui/control-feedback.css";
import { FilePicker } from "../file-picker";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
const onChoose = vi.fn<ComponentProps<typeof FilePicker>["onChoose"]>();
beforeEach(() => {
  onChoose.mockReset();
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function show(props: Partial<ComponentProps<typeof FilePicker>> = {}): Promise<HTMLInputElement> {
  render(<FilePicker label="Backup" kind="json" disabled={false} onChoose={onChoose} {...props} />, host);
  await settle();
  return host.querySelector("input") as HTMLInputElement;
}
const file = (name: string): File => new File(["{}"], name, { type: "application/json" });
const described = (input: HTMLInputElement): string =>
  (input.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? `missing ${id}`)
    .join(" | ");

it("hands over the file, shows its name and tells it to a screen reader", async () => {
  const input = await show();
  expect(described(input)).toBe("No file chosen");
  await userEvent.upload(input, file("synthetic.json"));
  await settle();
  expect(onChoose.mock.calls[0]?.[0].map((item) => item.name)).toEqual(["synthetic.json"]);
  expect(described(input)).toBe("synthetic.json");
});

it("forgets the file at once, so the same one can be chosen again", async () => {
  const input = await show();
  await userEvent.upload(input, file("synthetic.json"));
  expect(input.files).toHaveLength(0);
  await userEvent.upload(input, file("synthetic.json"));
  expect(onChoose).toHaveBeenCalledTimes(2);
});

it("closing the window without a file changes nothing", async () => {
  const input = await show();
  await userEvent.upload(input, file("synthetic.json"));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  expect(onChoose).toHaveBeenCalledTimes(1);
  expect(described(input)).toBe("synthetic.json");
});

it.each([false, true])(
  "the browser's control covers the whole box and is never seen (disabled: %s)",
  async (disabled) => {
    const input = await show({ disabled });
    const box = input.parentElement as HTMLElement;
    expect(getComputedStyle(input).opacity).toBe("0");
    const [inner, outer] = [input.getBoundingClientRect(), box.getBoundingClientRect()];
    expect(Math.abs(inner.width - outer.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(inner.height - outer.height)).toBeLessThanOrEqual(2);
    expect(outer.height).toBeGreaterThanOrEqual(44);
  },
);

it("as a button it is named by its label and takes several files", async () => {
  const input = await show({ look: "button", multiple: true, kind: "excel", label: "Choose Excel files" });
  expect(input.labels?.[0]?.textContent).toBe("Choose Excel files");
  expect(input.labels?.[0]?.classList.contains("primary")).toBe(true);
  expect(input.accept).toContain(".xlsx");
  await userEvent.upload(input, [
    new File(["a"], "a.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    new File(["b"], "b.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  ]);
  expect(onChoose.mock.calls[0]?.[0]).toHaveLength(2);
});

it("as a way back it is a second button, still named by its label", async () => {
  const input = await show({ look: "button", level: "secondary", kind: "excel", label: "Choose Excel files" });
  expect(input.labels?.[0]?.textContent).toBe("Choose Excel files");
  expect(input.labels?.[0]?.className).toBe("button secondary file-pick");
});

/** The pointer stays where the test before left it, in this file or another: both are compared at rest, so it goes away. */
async function parkPointer(): Promise<void> {
  const corner = document.createElement("div");
  corner.style.cssText = "position: fixed; inset: auto 0 0 auto; width: 4px; height: 4px";
  document.body.append(corner);
  await userEvent.hover(corner);
  corner.remove();
}

it.each(["primary", "secondary"] as const)(
  "the %s button-shaped picker is a label with the depth and the feedback of a real button",
  async (level) => {
    await parkPointer();
    render(
      <>
        <FilePicker label="Backup" kind="json" disabled={false} onChoose={onChoose} look="button" level={level} />
        <button type="button" class={level}>
          Backup
        </button>
      </>,
      host,
    );
    await settle();
    const label = host.querySelector("label") as HTMLElement;
    const [drawn, real] = [getComputedStyle(label), getComputedStyle(host.querySelector("button") as HTMLElement)];
    expect(drawn.boxShadow).not.toBe("none");
    await expect.poll(() => drawn.boxShadow).toBe(real.boxShadow);
    expect(drawn.transitionProperty).toBe(real.transitionProperty);
  },
);
