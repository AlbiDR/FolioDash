import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { TOLD_MS } from "../../hooks/told-wait";
import { DeferredView } from "../deferred-view";
import { onDemandView, ViewNotLoaded } from "../on-demand-view";

const host = document.createElement("main");
host.id = "main-content";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  delete host.dataset["arrival"];
});

function Page(props: { readonly name: string }) {
  const [presses, setPresses] = useState(0);
  return (
    <button
      type="button"
      onClick={() => {
        setPresses(presses + 1);
      }}
    >
      {props.name} {presses}
    </button>
  );
}

it("draws a loaded view in the same frame, with nothing empty before it", async () => {
  const View = onDemandView(() => Promise.resolve(Page));
  expect(View.loaded()).toBe(false);
  await View.load();
  expect(View.loaded()).toBe(true);
  render(
    <DeferredView>
      <View name="Months" />
    </DeferredView>,
    host,
  );
  expect(host.textContent).toBe("Months 0");
});

it("fetches once, and again only after a failure", async () => {
  const fetchView = vi.fn(() => Promise.resolve(Page));
  fetchView.mockRejectedValueOnce(new Error("offline"));
  const View = onDemandView(fetchView);
  await expect(View.load()).rejects.toThrow(ViewNotLoaded);
  expect(View.loaded()).toBe(false);
  await Promise.all([View.load(), View.load()]);
  await View.load();
  expect(fetchView).toHaveBeenCalledTimes(2);
});

it("keeps what a person did in a view that was opened before it had loaded", async () => {
  const View = onDemandView(() => Promise.resolve(Page));
  const show = (name: string): void => {
    render(
      <DeferredView>
        <View name={name} />
      </DeferredView>,
      host,
    );
  };
  show("Months");
  expect(host.textContent).toBe("");
  await expect.poll(() => host.textContent).toBe("Months 0");
  host.querySelector("button")?.click();
  await expect.poll(() => host.textContent).toBe("Months 1");
  show("By month");
  expect(host.textContent).toBe("By month 1");
});

it("says at once that a page opened from another one is still loading", async () => {
  const View = onDemandView<{ readonly name: string }>(() => new Promise(() => undefined));
  host.dataset["arrival"] = "entered";
  render(
    <DeferredView>
      <View name="Months" />
    </DeferredView>,
    host,
  );
  // Drawn within this task's own follow-up work, so before the browser shows a frame.
  await Promise.resolve();
  await Promise.resolve();
  expect(host.textContent).toContain("Loading view");
});

it("does not blink when a page is left and opened again while its code is on the way", async () => {
  let arrive: (view: typeof Page) => void = () => undefined;
  const View = onDemandView(
    () =>
      new Promise<typeof Page>((resolve) => {
        arrive = resolve;
      }),
  );
  host.dataset["arrival"] = "entered";
  const open = (): void => {
    render(
      <DeferredView>
        <View name="Months" />
      </DeferredView>,
      host,
    );
  };
  const pause = (time: number) => new Promise((resolve) => setTimeout(resolve, time));
  open();
  await pause(TOLD_MS + 50);
  render(null, host);
  open();
  await pause(50);
  arrive(Page);
  await pause(TOLD_MS / 2);
  expect(host.textContent).toContain("Loading view");
  await expect.poll(() => host.textContent).toBe("Months 0");
});

it("blames the connection only when the view's code did not arrive", async () => {
  const Missing = onDemandView<object>(() => Promise.reject(new TypeError("Failed to fetch")));
  render(
    <DeferredView>
      <Missing />
    </DeferredView>,
    host,
  );
  await expect.poll(() => host.textContent).toContain("Check your connection");
  expect(host.textContent).toContain("This view could not load");
  render(null, host);

  // A TypeError too: what failed is told by where it failed, never by the kind of error.
  const Broken = onDemandView<object>(() =>
    Promise.resolve(() => {
      throw new TypeError("a fault in the view");
    }),
  );
  await Broken.load();
  render(
    <DeferredView>
      <Broken />
    </DeferredView>,
    host,
  );
  await expect.poll(() => host.textContent).toContain("This view stopped working");
  expect(host.textContent).toContain("not in your connection");
  expect(host.querySelector("button")?.textContent).toBe("Reload view");
});
