import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../motion/layers.css";
import { ShowWhen } from "../show-when";

const host = document.createElement("div");
host.style.cssText = "display:grid;row-gap:16px";
document.body.append(host);
afterEach(() => {
  vi.restoreAllMocks();
  render(null, host);
  host.replaceChildren();
});

const wrapper = (): HTMLElement | null => host.querySelector(".presence");

/** Shows an error that may be missing. `write` sees every value the content is drawn with. */
function showError(error: string | undefined, write: (text: string) => void = () => undefined): void {
  render(
    <ShowWhen value={error}>
      {(text) => {
        write(text);
        return (
          <p id="error">
            {text.toUpperCase()} <button type="button">Fix</button>
          </p>
        );
      }}
    </ShowWhen>,
    host,
  );
}

async function gone(): Promise<void> {
  await vi.waitFor(
    () => {
      expect(wrapper()).toBeNull();
    },
    { timeout: 5000 },
  );
}

it("draws plain content for a yes and nothing for a no, with the class it was given", async () => {
  const show = (value: boolean): void => {
    render(
      <ShowWhen value={value} class="cell-12">
        <p>Saved</p>
      </ShowWhen>,
      host,
    );
  };
  show(false);
  expect(host.childElementCount).toBe(0);
  show(true);
  expect(host.textContent).toBe("Saved");
  expect(wrapper()?.classList.contains("cell-12")).toBe(true);
  show(false);
  await gone();
});

it("gives the content the value itself, and never runs it while there is none", async () => {
  const write = vi.fn();
  showError(undefined, write);
  expect(write).not.toHaveBeenCalled();
  showError("Wrong", write);
  expect(write.mock.calls).toEqual([["Wrong"]]);
  expect(host.querySelector("#error")?.textContent).toBe("WRONG Fix");
  showError(undefined, write);
  await gone();
  expect(write).toHaveBeenCalledTimes(1);
});

it("treats an empty text or list as nothing, and zero as something", () => {
  const drawn = (value: unknown): string => {
    render(null, host);
    render(<ShowWhen value={value}>{(present) => <p>{JSON.stringify(present)}</p>}</ShowWhen>, host);
    return host.textContent;
  };
  expect([undefined, null, false, "", []].map(drawn)).toEqual(["", "", "", "", ""]);
  expect([0, true, " ", ["a"], {}].map(drawn)).toEqual(["0", "true", '" "', '["a"]', "{}"]);
});

it("keeps the last content while it leaves, where it can no longer be focused or read out", async () => {
  showError("Wrong");
  const button = host.querySelector("button") as HTMLButtonElement;
  button.focus();
  expect(document.activeElement).toBe(button);
  button.blur();

  showError(undefined);
  expect(host.querySelector("#error")?.textContent).toBe("WRONG Fix");
  expect(wrapper()?.inert).toBe(true);
  expect(wrapper()?.getAttribute("aria-hidden")).toBe("true");
  button.focus();
  expect(document.activeElement).not.toBe(button);
  await gone();
});

it("shows a new value at once when the mind changes mid-exit", async () => {
  showError("First");
  const content = host.querySelector("#error");
  showError(undefined);
  expect(wrapper()?.getAttribute("data-present")).toBe("false");
  showError("Second");
  expect(host.querySelector("#error")?.textContent).toBe("SECOND Fix");
  // The same element carries on, so nothing arrives a second time.
  expect(host.querySelector("#error")).toBe(content);
  expect(wrapper()?.inert).toBe(false);
  expect(wrapper()?.hasAttribute("aria-hidden")).toBe(false);
  await vi.waitFor(
    () => {
      expect(wrapper()?.getAttribute("data-settled")).toBe("true");
    },
    { timeout: 5000 },
  );
  expect(host.querySelector("#error")?.textContent).toBe("SECOND Fix");
});

it("removes its content at once under reduced motion", () => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  vi.spyOn(media, "matches", "get").mockReturnValue(true);
  vi.spyOn(window, "matchMedia").mockReturnValue(media);
  showError("Wrong");
  expect(host.querySelector("#error")).not.toBeNull();
  showError(undefined);
  expect(host.childElementCount).toBe(0);
});
