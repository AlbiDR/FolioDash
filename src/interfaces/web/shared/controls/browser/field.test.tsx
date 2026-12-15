// The app loads preact/compat, which changes how some field events are named, so the field is tested with it.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import { Field } from "../field";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

/** The shakes running on an element: the only motion here that moves it with `transform`. */
const shakes = (element: Element | null): number =>
  (element?.getAnimations() ?? []).filter((animation) =>
    (animation.effect as KeyframeEffect).getKeyframes().some((frame) => String(frame["transform"]).includes("6px")),
  ).length;

/** A field judged as it is typed: only "ok" is right. */
function Judged() {
  const [value, setValue] = useState("");
  return (
    <Field
      label="Synthetic"
      error={value === "" || value === "ok" ? undefined : "Type ok."}
      hint="A hint."
      note={<hr />}
    >
      {(control) => (
        <input
          {...control}
          value={value}
          onInput={(event) => {
            setValue(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}

it("gives each field its own id, so a label always names its own control", () => {
  render(
    <>
      <Field label="First">{(control) => <input {...control} />}</Field>
      <Field label="Second">{(control) => <select {...control} />}</Field>
      <Field label="Third">{(control) => <textarea {...control} />}</Field>
    </>,
    host,
  );
  const named = [...host.querySelectorAll("label")].map((label) => [label.textContent, label.control?.localName]);
  expect(named).toEqual([
    ["First", "input"],
    ["Second", "select"],
    ["Third", "textarea"],
  ]);
  for (const control of host.querySelectorAll("input, select, textarea")) {
    expect(control.getAttribute("aria-invalid")).toBe("false");
    expect(control.hasAttribute("aria-describedby")).toBe(false);
  }
});

it("links the error before the hint, and only while there is one", async () => {
  render(<Judged />, host);
  const input = host.querySelector("input") as HTMLInputElement;
  const described = (): (string | null | undefined)[] =>
    (input.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);
  expect(described()).toEqual(["A hint."]);
  await userEvent.click(input);
  await userEvent.keyboard("no");
  await vi.waitFor(() => {
    expect(described()).toEqual(["Type ok.", "A hint."]);
  });
  expect(shakes(input)).toBe(0);
  await userEvent.tab();
  expect(shakes(input)).toBe(1);
  await userEvent.clear(input);
  await userEvent.type(input, "ok");
  await vi.waitFor(() => {
    expect(described()).toEqual(["A hint."]);
  });
  expect(input.getAttribute("aria-invalid")).toBe("false");
});

it("shakes whatever draws the edge when the screen refuses an answer", async () => {
  const show = (invalid: boolean, edge: "control" | "field"): void => {
    render(
      <Field key={edge} id="refused" label="Synthetic" invalid={invalid} edge={edge} describedBy="elsewhere">
        {(control) => <select {...control} />}
      </Field>,
      host,
    );
  };
  for (const edge of ["control", "field"] as const) {
    show(false, edge);
    show(true, edge);
    await vi.waitFor(() => {
      expect(shakes(host.querySelector(edge === "field" ? ".field" : "select"))).toBe(1);
    });
    expect(host.querySelector("select")?.getAttribute("aria-describedby")).toBe("elsewhere");
  }
});
