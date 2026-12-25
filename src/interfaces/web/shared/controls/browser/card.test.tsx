// The app loads preact/compat, so the card is tested with it.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, expect, it } from "vitest";
import { Card } from "../cards/card";
import { CardHeader } from "../cards/card-header";
import { Stratum } from "../cards/stratum";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const root = (): HTMLElement => host.firstElementChild as HTMLElement;
const heading = (): HTMLElement => host.querySelector(".card-title") as HTMLElement;
const spoken = (): string => document.querySelector('[data-announcer="polite"]')?.textContent ?? "";
const frame = (): Promise<number> => new Promise(requestAnimationFrame);

it("draws a card without a title as its surface and what it holds, and nothing else", () => {
  render(
    <Card class="cell-12 about-data">
      <p>Synthetic</p>
    </Card>,
    host,
  );
  expect(host.innerHTML).toBe('<div class="card cell-12 about-data"><p>Synthetic</p></div>');
  render(<Card>Synthetic</Card>, host);
  expect(host.innerHTML).toBe('<div class="card">Synthetic</div>');
});

it("puts the title and its words straight into the card, with no wrapper", () => {
  render(
    <Card title="Funds" subtitle={<>{3} held</>}>
      <ul />
    </Card>,
    host,
  );
  expect(host.innerHTML).toBe(
    '<div class="card"><h2 class="card-title">Funds</h2><p class="card-subtitle">3 held</p><ul></ul></div>',
  );
  render(<Card title="Monthly returns" level={3} titleId="returns" titleClass="wide" />, host);
  expect(host.innerHTML).toBe('<div class="card"><h3 id="returns" class="card-title wide">Monthly returns</h3></div>');
});

it("sets a state beside the title, with the label above it and the words below the row", () => {
  render(<Card title="Your averages" subtitle="Saved entries only." state={<b>Estimate</b>} />, host);
  expect(root().innerHTML).toBe(
    '<div class="card-head"><h2 class="card-title">Your averages</h2><b>Estimate</b></div><p class="card-subtitle">Saved entries only.</p>',
  );
  render(<Card title="Monday" eyebrow="Record a day" state={<b>Complete</b>} />, host);
  expect(root().innerHTML).toBe(
    '<div class="card-head"><div><p class="eyebrow">Record a day</p><h2 class="card-title">Monday</h2></div><b>Complete</b></div>',
  );
});

it("sets controls beside the title and its words, and keeps an empty row for no state", () => {
  render(<Card title="Your week" subtitle="Monday to Friday" controls={<i>Next</i>} />, host);
  expect(root().innerHTML).toBe(
    '<div class="card-head"><div><h2 class="card-title">Your week</h2><p class="card-subtitle">Monday to Friday</p></div><i>Next</i></div>',
  );
  render(<Card title="Your record" state={null} />, host);
  expect(root().innerHTML).toBe('<div class="card-head"><h2 class="card-title">Your record</h2></div>');
});

it("draws the plain look without the card's surface class", () => {
  render(<Card look="plain" class="account-health" title="Verify" />, host);
  expect(root().className).toBe("card-plain account-health");
});

it("draws the deep look as a card without padding, whose bands bring their own", () => {
  render(
    <Card look="deep" as="section" aria-label="Synthetic total">
      <Stratum step={0} class="head">
        Total
      </Stratum>
      <Stratum step={2} as="dl" holds="text">
        <dt>Days</dt>
      </Stratum>
      <Stratum step={4} holds="row">
        Open
      </Stratum>
    </Card>,
    host,
  );
  expect(root().className).toBe("card hero");
  expect([...root().children].map((band) => [band.localName, band.className, band.getAttribute("data-step")])).toEqual([
    ["div", "stratum head", "0"],
    ["dl", "stratum stratum-text", "2"],
    ["div", "stratum stratum-row", "4"],
  ]);
  expect(getComputedStyle(root()).padding).toBe("0px");
  // The last band is as round as the card, which therefore cuts nothing that stands out.
  const last = getComputedStyle(root().lastElementChild as Element);
  expect(last.borderEndEndRadius).toBe(getComputedStyle(root()).borderEndEndRadius);
  expect(getComputedStyle(root()).overflow).toBe("visible");
});

it("names a landmark by its title or by its label, and leaves a plain box unnamed", () => {
  render(<Card as="section" title="Funds" titleId="funds" />, host);
  expect(root().tagName).toBe("SECTION");
  expect(root().getAttribute("aria-labelledby")).toBe("funds");
  expect(heading().id).toBe("funds");
  render(<Card as="article" aria-label="Annual total" />, host);
  expect(root().tagName).toBe("ARTICLE");
  expect(root().getAttribute("aria-label")).toBe("Annual total");
  expect(root().hasAttribute("aria-labelledby")).toBe(false);
  render(<Card title="Funds" titleId="funds" />, host);
  expect(root().hasAttribute("aria-labelledby")).toBe(false);
});

it("hands its ref and any other attribute to the element on the page", () => {
  const element = createRef<HTMLElement>();
  render(<Card ref={element} id="record" data-dirty={true} title="Your record" />, host);
  expect(element.current).toBe(root());
  expect(root().id).toBe("record");
  expect(root().dataset["dirty"]).toBe("true");
});

it("lets code focus the title only where it is asked to", () => {
  const title = createRef<HTMLHeadingElement>();
  render(<Card title="Your checkpoints" titleRef={title} />, host);
  title.current?.focus();
  expect(document.activeElement).toBe(heading());
  render(<Card title="Your checkpoints" focusable />, host);
  expect(heading().getAttribute("tabindex")).toBe("-1");
  render(<Card title="Your checkpoints" />, host);
  expect(heading().hasAttribute("tabindex")).toBe(false);
});

it("speaks new words under the title, and stays quiet when the card arrives", async () => {
  const show = (words: string): void => {
    render(<CardHeader title="Synthetic week" subtitle={words} spoken="subtitle" />, host);
  };
  show("First synthetic week");
  await frame();
  expect(spoken()).not.toContain("First synthetic week");
  show("Second synthetic week");
  await frame();
  expect(spoken()).toContain("Second synthetic week");
});

it("draws a new spoken title as a new element, and speaks it once it may", async () => {
  const title = createRef<HTMLHeadingElement>();
  const show = (words: string, quietAtFirst?: boolean): void => {
    render(<CardHeader title={words} titleRef={title} spoken="title" quietAtFirst={quietAtFirst} />, host);
  };
  show("Synthetic Monday");
  const first = heading();
  expect(title.current).toBe(first);
  await frame();
  expect(spoken()).not.toContain("Synthetic Monday");
  show("Synthetic Tuesday", false);
  expect(heading()).not.toBe(first);
  await frame();
  expect(spoken()).toContain("Synthetic Tuesday");
});
