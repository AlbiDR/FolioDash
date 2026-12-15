import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { ConnectOutcome } from "../../../../../applications/session/session-model";
import "../../../shared/tokens.css";
import { DemoNotice } from "../demo-notice";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const neverSettles = (): Promise<ConnectOutcome> => new Promise(() => undefined);

function sentence(): string {
  return (host.querySelector(".demo-notice > p") as HTMLParagraphElement).textContent;
}

it("asks to continue with Google when a Google client is configured", () => {
  render(<DemoNotice thing="portfolio" next="see your own statements" clientConfigured connect={neverSettles} />, host);
  expect(sentence()).toBe("Sample portfolio. Continue with Google to see your own statements.");
  expect(sentence()).not.toContain("Your data");
  expect((host.querySelector(".demo-notice > button") as HTMLButtonElement).disabled).toBe(false);
  expect(host.querySelector(".demo-notice a[href='./privacy/']")).toBeNull();
});

it("sends the person to Your data in one line, with no button, when no client is configured", () => {
  render(
    <DemoNotice
      thing="checkpoint log"
      next="record your own checkpoints"
      clientConfigured={false}
      connect={neverSettles}
    />,
    host,
  );
  expect(sentence()).toBe("Sample checkpoint log. Start your own on Your data.");
  expect(host.querySelector(".demo-notice > p a")?.getAttribute("href")).toBe("#connection");
  expect(host.querySelector(".demo-notice > button")).toBeNull();
});

it("points below and offers no button or privacy link where the screen connects itself", () => {
  render(<DemoNotice thing="connection" next="use your own data" clientConfigured />, host);
  expect(sentence()).toBe("Sample connection. Continue with Google below to use your own data.");
  expect(host.querySelector(".demo-notice > button")).toBeNull();
});

it("keeps the first sentence while the Google sign-in is open", async () => {
  render(<DemoNotice thing="fund" next="see your own funds" clientConfigured connect={neverSettles} />, host);
  (host.querySelector(".demo-notice > button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(sentence()).toBe("Sample fund. Complete the Google sign-in to continue.");
  });
  expect(host.querySelector(".demo-notice")?.getAttribute("data-busy")).toBe("true");
});
