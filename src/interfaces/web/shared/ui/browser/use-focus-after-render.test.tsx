import { render, type JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { useFocusAfterRender } from "../../hooks/use-focus-after-render";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  window.scrollTo(0, 0);
});

/** Asks for the field before the state change that shows it, as the fund rows do. `shownAt` is the step that shows it. */
function Form(props: { readonly shownAt: number; readonly spacer?: number }): JSX.Element {
  const [step, setStep] = useState(0);
  const focusAfterRender = useFocusAfterRender();
  return (
    <div>
      <button
        type="button"
        id="ask"
        onClick={() => {
          focusAfterRender("field");
          setStep(1);
        }}
      >
        Add a field
      </button>
      <button
        type="button"
        id="next"
        onClick={() => {
          setStep(step + 1);
        }}
      >
        Next step
      </button>
      {props.spacer !== undefined && <div style={{ blockSize: `${String(props.spacer)}px` }} />}
      {step >= props.shownAt && <input id="field" aria-label="New field" />}
    </div>
  );
}

const click = (id: string): void => {
  host.querySelector<HTMLButtonElement>(`#${id}`)?.click();
};

it("focuses the field that the requested change shows", async () => {
  render(<Form shownAt={1} />, host);
  click("ask");
  await vi.waitFor(() => {
    expect(document.activeElement?.id).toBe("field");
  });
});

it("keeps the request until a later render shows the field", async () => {
  render(<Form shownAt={2} />, host);
  click("ask");
  await new Promise((done) => setTimeout(done, 50));
  expect(host.querySelector("#field")).toBeNull();
  expect(document.activeElement?.id).not.toBe("field");
  click("next");
  await vi.waitFor(() => {
    expect(document.activeElement?.id).toBe("field");
  });
});

it("scrolls a field below the visible area just far enough to show it", async () => {
  render(<Form shownAt={1} spacer={window.innerHeight * 3} />, host);
  click("ask");
  await vi.waitFor(() => {
    expect(document.activeElement?.id).toBe("field");
  });
  const box = (host.querySelector("#field") as HTMLElement).getBoundingClientRect();
  // "Nearest" brings its bottom edge to the bottom of the view, not its top to the top.
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(Math.abs(box.bottom - document.documentElement.clientHeight)).toBeLessThanOrEqual(1);
});

/** A Check button that changes no state but asks for the problem's focus, as a second press of Save does. */
function Checker(): JSX.Element {
  const problem = useRef<HTMLParagraphElement>(null);
  const focusAfterRender = useFocusAfterRender();
  return (
    <div>
      <button
        type="button"
        id="check"
        onClick={() => {
          focusAfterRender(() => problem.current);
        }}
      >
        Check
      </button>
      <p ref={problem} tabIndex={-1} id="problem">
        Synthetic problem
      </p>
    </div>
  );
}

it("focuses an element found by a function, even when nothing else changed, every time it is asked", async () => {
  render(<Checker />, host);
  for (const press of [1, 2]) {
    expect(press).toBeGreaterThan(0);
    host.querySelector<HTMLButtonElement>("#check")?.focus();
    click("check");
    await vi.waitFor(() => {
      expect(document.activeElement?.id).toBe("problem");
    });
  }
});
