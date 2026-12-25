// The app loads preact/compat, so the notice is tested with it.
import "preact/compat";
import { type ComponentProps, createRef, render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { cdp, server } from "vitest/browser";
import "../../tokens.css";
import "../../ui/drawings/icon-shapes.css";
import "../../../app/styles/content-and-notices.css";
import "../../ui/motion/layers.css";
import "../../ui/motion/state-charts.css";
import "../../ui/motion/state-controls.css";
import "../../ui/control-feedback.css";
import { Presence } from "../../ui/presence";
import { Banner } from "../banner";
import { Field } from "../field";
import { Notice } from "../notice";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  vi.restoreAllMocks();
  render(null, host);
  host.replaceChildren();
});

type Tone = ComponentProps<typeof Notice>["tone"];
const root = (): HTMLElement => host.firstElementChild as HTMLElement;
/** Names of the CSS animations on an element itself, not on its icon. */
const entrances = (element: Element): string[] =>
  element.getAnimations().flatMap((item) => (item instanceof CSSAnimation ? [item.animationName] : []));

it("gives each tone its own look and its own announcement", () => {
  const drawn = (["info", "busy", "success", "warning", "error", "unknown", "result"] as const).map((tone: Tone) => {
    render(
      <Notice key={tone} tone={tone}>
        Synthetic
      </Notice>,
      host,
    );
    const icon = getComputedStyle(root(), "::before");
    const { boxShadow: edge } = getComputedStyle(root());
    const mark = icon.backgroundColor;
    return { tone, role: root().dataset["spoken"], busy: root().dataset["busy"], icon: icon.maskImage, mark, edge };
  });
  expect(drawn.map(({ tone, role, busy }) => [tone, role, busy])).toEqual([
    ["info", "polite", undefined],
    ["busy", "polite", "true"],
    ["success", "polite", undefined],
    ["warning", "polite", undefined],
    ["error", "urgent", undefined],
    ["unknown", "urgent", undefined],
    ["result", "polite", undefined],
  ]);
  // The icon's shape differs, so a tone never rests on color alone.
  const icons = new Map(drawn.map(({ tone, icon }) => [tone, icon]));
  expect(new Set(icons.values()).size).toBe(7);
  expect([...icons.values()]).not.toContain("none");
  // An unknown outcome shares neither its mark's color nor its edge with a failure, a success or a warning.
  const unknown = drawn.find(({ tone }) => tone === "unknown");
  for (const other of drawn.filter(({ tone }) => ["error", "success", "warning"].includes(tone))) {
    expect(other.mark, other.tone).not.toBe(unknown?.mark);
    expect(other.edge, other.tone).not.toBe(unknown?.edge);
  }
});

it("names a region by its title, or by its own label where the title is a question or a date", () => {
  render(
    <Notice tone="warning" role="region" title="Review synthetic?">
      Synthetic
    </Notice>,
    host,
  );
  const title = root().querySelector("h3");
  expect(root().getAttribute("aria-labelledby")).toBe(title?.id);
  expect(root().getAttribute("aria-label")).toBeNull();
  render(
    <Notice tone="warning" role="region" title="Review synthetic?" label="Synthetic review">
      Synthetic
    </Notice>,
    host,
  );
  expect(root().getAttribute("aria-label")).toBe("Synthetic review");
  expect(root().getAttribute("aria-labelledby")).toBeNull();
});

it("is announced otherwise only where the screen says so", () => {
  render(
    <Notice tone="warning" role="alert">
      Synthetic
    </Notice>,
    host,
  );
  expect(root().dataset["spoken"]).toBe("urgent");
  expect(root().hasAttribute("role")).toBe(false);
  render(
    <Notice tone="error" role="static" title="Title">
      Synthetic
    </Notice>,
    host,
  );
  expect(root().hasAttribute("role")).toBe(false);
  expect(root().hasAttribute("data-spoken")).toBe(false);
  expect(root().hasAttribute("aria-labelledby")).toBe(false);
  render(
    <Notice tone="result" role="region" level={4} title="Read in a different form">
      Synthetic
    </Notice>,
    host,
  );
  expect(root().localName).toBe("section");
  expect(root().hasAttribute("role")).toBe(false);
  expect(root().hasAttribute("data-spoken")).toBe(false);
  const name = document.getElementById(root().getAttribute("aria-labelledby") ?? "");
  expect([name?.localName, name?.textContent]).toEqual(["h4", "Read in a different form"]);
});

it("lets a screen move focus to its title, and adds no tab stop for it", () => {
  const title = createRef<HTMLHeadingElement>();
  render(<Notice tone="error" title="This cannot be imported" titleRef={title} />, host);
  title.current?.focus();
  expect(document.activeElement).toBe(host.querySelector("h3"));
  expect(title.current?.tabIndex).toBe(-1);
  render(<Notice key="plain" tone="error" title="Plain" />, host);
  expect(host.querySelector("h3")?.hasAttribute("tabindex")).toBe(false);
});

it("explains the field that points to it", () => {
  render(
    <>
      <Field label="Total value" invalid describedBy="synthetic-problem">
        {(control) => <input {...control} />}
      </Field>
      <Notice tone="warning" role="alert" id="synthetic-problem">
        <p>Enter an amount.</p>
      </Notice>
    </>,
    host,
  );
  const described = host.querySelector("input")?.getAttribute("aria-describedby") ?? "";
  expect(document.getElementById(described)?.textContent).toBe("Enter an amount.");
});

it("puts the title first, then the words, then the actions under them", () => {
  render(
    <Notice
      tone="error"
      title="Not saved"
      class="synthetic"
      action={
        <>
          <button type="button">Check</button>
          <button type="button">Resume</button>
        </>
      }
    >
      <p>Nothing was saved.</p>
      <ul>
        <li>One reason</li>
      </ul>
    </Notice>,
    host,
  );
  expect([...root().children].map((child) => child.localName)).toEqual(["h3", "p", "ul", "button", "button"]);
  expect(root().classList.contains("synthetic")).toBe(true);
  const words = root().querySelector("ul") as HTMLElement;
  for (const button of root().querySelectorAll("button"))
    expect(button.getBoundingClientRect().top).toBeGreaterThanOrEqual(words.getBoundingClientRect().bottom);
});

it("stays the same element while work goes on and ends, so the change is announced and nothing arrives twice", () => {
  render(
    <Notice tone="busy">
      <p>Reading the file…</p>
    </Notice>,
    host,
  );
  const notice = root();
  const turning = notice.getAnimations({ subtree: true }).filter((item) => item instanceof CSSAnimation);
  expect(turning.map((item) => item.animationName)).toContain("busy-turn");
  const [entrance] = notice.getAnimations();
  render(
    <Notice tone="warning">
      <p>The file has problems.</p>
    </Notice>,
    host,
  );
  expect(root()).toBe(notice);
  expect(notice.dataset["busy"]).toBeUndefined();
  expect(notice.textContent).toBe("The file has problems.");
  expect(notice.getAnimations()).toContain(entrance);
  expect(entrances(notice)).toEqual(["disclosure-enter"]);
});

it("arrives by itself on its own, at once, and leaves the arrival to Presence inside one", () => {
  for (const tone of ["info", "success", "warning", "error", "result"] as const) {
    render(
      <Notice key={tone} tone={tone}>
        Alone
      </Notice>,
      host,
    );
    expect(entrances(root()), tone).toHaveLength(1);
    expect(root().getAnimations()[0]?.effect?.getTiming().delay, tone).toBe(0);
    render(
      <Presence key={`${tone}-inside`} show>
        <Notice tone={tone}>Inside</Notice>
      </Presence>,
      host,
    );
    const inside = host.querySelector(".presence-content")?.firstElementChild as HTMLElement;
    expect(inside.textContent).toBe("Inside");
    expect(entrances(inside), tone).toEqual([]);
  }
});

it("is the Banner's base, so a banner is announced and shows work like any notice", () => {
  render(
    <Banner
      kind="synthetic"
      busy
      problem={<i />}
      action={<button type="button">Go</button>}
      after={<a href="#x">More</a>}
    >
      Sample.
    </Banner>,
    host,
  );
  expect([...root().classList]).toEqual(["notice", "banner", "synthetic"]);
  expect([root().dataset["spoken"], root().dataset["busy"]]).toEqual(["polite", "true"]);
  expect([...root().children].map((child) => child.localName)).toEqual(["p", "i", "button", "a"]);
});

it("goes at once when motion is reduced, without a leaving copy", () => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  vi.spyOn(media, "matches", "get").mockReturnValue(true);
  vi.spyOn(window, "matchMedia").mockReturnValue(media);
  const show = (shown: boolean): void => {
    render(
      <Presence show={shown}>
        <Notice tone="error">Not saved.</Notice>
      </Presence>,
      host,
    );
  };
  show(true);
  expect(host.textContent).toBe("Not saved.");
  show(false);
  expect(host.textContent).toBe("");
});

// Only Chromium lets a page test switch the real media setting; the rule it reads is plain CSS shared by every engine.
it.runIf(server.browser === "chromium")("keeps every state visible and still under reduced motion", async () => {
  const devtools = cdp() as unknown as { send: (method: string, options: object) => Promise<unknown> };
  const prefer = (value: string): Promise<unknown> =>
    devtools.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
  await prefer("reduce");
  expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
  try {
    for (const tone of ["busy", "success", "error", "result"] as const) {
      render(
        <Notice key={tone} tone={tone}>
          Still
        </Notice>,
        host,
      );
      expect(root().getAnimations({ subtree: true }), tone).toEqual([]);
      expect(getComputedStyle(root()).opacity, tone).toBe("1");
    }
  } finally {
    await prefer("");
  }
});
